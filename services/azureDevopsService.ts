
import { type WiqlResponse, type WorkItemBatchResponse, type WorkItem, type CommentsResponse, type Comment } from '../types';

const fetchAzureApi = async <T,>(url: string, pat: string, options: RequestInit = {}): Promise<T> => {
    const headers = new Headers(options.headers);
    headers.set('Authorization', `Basic ${btoa(`:${pat}`)}`);
    if (options.method === 'POST' || options.method === 'PATCH') {
        headers.set('Content-Type', 'application/json');
    }

    let response: Response;
    try {
        response = await fetch(url, { ...options, headers });
    } catch (error) {
        throw new Error('Error de red o CORS. Verifica tu conexión.');
    }

    const responseText = await response.text();

    if (!response.ok) {
        let errorMessage = `Error de API: ${response.status}`;
        if (response.status === 401) {
            errorMessage = 'Token (PAT) inválido o expirado.';
        } else if (responseText) {
             try {
                const errorData = JSON.parse(responseText);
                errorMessage = errorData.message || errorMessage;
             } catch (e) {
                 // Fallback
             }
        }
        throw new Error(errorMessage);
    }
    
    if (!responseText) return null as T;
    
    try {
        return JSON.parse(responseText);
    } catch (e) {
        throw new Error('Respuesta inválida del servidor.');
    }
};

// Función auxiliar para obtener detalles (incluyendo relaciones)
export const getWorkItemDetails = async (pat: string, orgUrl: string, ids: number[]): Promise<WorkItem[]> => {
    if (ids.length === 0) return [];

    const BATCH_SIZE = 200;
    const uniqueIds = [...new Set(ids)];
    const idChunks: number[][] = [];

    for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
        idChunks.push(uniqueIds.slice(i, i + BATCH_SIZE));
    }

    const fetchPromises = idChunks.map(async (chunk) => {
        const idsString = chunk.join(',');
        
        // CORRECCIÓN: Se eliminó &fields=... porque causa conflicto con $expand=relations
        const detailsUrl = `${orgUrl}/_apis/wit/workitems?ids=${idsString}&$expand=relations&api-version=7.1-preview.3`;

        const detailsResult = await fetchAzureApi<WorkItemBatchResponse>(detailsUrl, pat, {
            method: 'GET'
        });

        return detailsResult?.value || [];
    });

    const resultsArrays = await Promise.all(fetchPromises);
    return resultsArrays.flat();
};

// Trae tickets activos asignados al usuario y calcula las horas invertidas basándose en hijos 'Linea'
export const getInitialWorkItems = async (pat: string, orgUrl: string, projectName: string): Promise<WorkItem[]> => {
    const wiqlUrl = `${orgUrl}/${projectName}/_apis/wit/wiql?api-version=7.1-preview.2`;
    
    // 1. Obtener Tickets padres asignados
    const query = {
        query: `
            SELECT [System.Id] 
            FROM WorkItems 
            WHERE [System.TeamProject] = @project 
            AND [System.AssignedTo] = @Me 
            AND [System.State] NOT IN ('Closed', 'Removed', 'Done', 'Cut')
            AND [System.WorkItemType] <> 'Linea'
            ORDER BY [System.CreatedDate] DESC
        `
    };

    const wiqlResult = await fetchAzureApi<WiqlResponse>(wiqlUrl, pat, {
        method: 'POST',
        body: JSON.stringify(query)
    });

    if (!wiqlResult || !wiqlResult.workItems || wiqlResult.workItems.length === 0) {
        return [];
    }

    const parentIds = wiqlResult.workItems.map(item => item.id);
    
    // 2. Obtener detalles de los padres para ver sus relaciones
    const parentItems = await getWorkItemDetails(pat, orgUrl, parentIds);

    // 3. Recolectar IDs de todos los hijos para calcular horas
    const allChildIds: number[] = [];
    parentItems.forEach(parent => {
        if (parent.relations) {
            parent.relations.forEach(rel => {
                if (rel.rel === 'System.LinkTypes.Hierarchy-Forward') {
                    // Extraer ID de la URL (ej: .../workItems/1234)
                    const idPart = rel.url.split('/').pop();
                    if (idPart) allChildIds.push(parseInt(idPart, 10));
                }
            });
        }
    });

    // 4. Obtener detalles de los hijos (si existen)
    let childItemsMap = new Map<number, WorkItem>();
    if (allChildIds.length > 0) {
        const childDetails = await getWorkItemDetails(pat, orgUrl, allChildIds);
        childDetails.forEach(child => childItemsMap.set(child.id, child));
    }

    // 5. Asociar horas a los padres
    const processedItems = parentItems.map(parent => {
        let calculatedInvestedHours = 0;

        if (parent.relations) {
            parent.relations.forEach(rel => {
                if (rel.rel === 'System.LinkTypes.Hierarchy-Forward') {
                    const childId = parseInt(rel.url.split('/').pop() || '0', 10);
                    const child = childItemsMap.get(childId);
                    
                    // Si el hijo existe y es de tipo Linea (o similar), sumamos sus horas
                    if (child) {
                        const type = child.fields['System.WorkItemType'].toLowerCase();
                        if (type.includes('linea')) {
                            const hours = child.fields['Custom.Horas'] || 0;
                            calculatedInvestedHours += hours;
                        }
                    }
                }
            });
        }

        return {
            ...parent,
            investedHours: calculatedInvestedHours
        };
    });

    return processedItems;
};

export const getWorkItemComments = async (pat: string, orgUrl: string, projectName: string, workItemId: number): Promise<Comment[]> => {
    const commentsUrl = `${orgUrl}/${projectName}/_apis/wit/workitems/${workItemId}/comments?$expand=renderedText&api-version=7.1-preview.3`;
    const result = await fetchAzureApi<CommentsResponse>(commentsUrl, pat);
    return result?.comments || [];
};
