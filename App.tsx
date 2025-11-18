import React, { useState, useCallback, useEffect } from 'react';
import { PatInput } from './components/PatInput';
import { getInitialWorkItems, getWorkItemComments } from './services/azureDevopsService';
import { type WorkItem, type Comment } from './types';
import { WorkItemDetailModal } from './components/WorkItemDetailModal';
import { ReportsView } from './components/ReportsView';
import { ActiveTicketList } from './components/ActiveTicketList';

const App: React.FC = () => {
    const [pat, setPat] = useState<string>('');
    const [orgName, setOrgName] = useState<string>('');
    const [projectName, setProjectName] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    
    // Estado principal de datos
    const [workItems, setWorkItems] = useState<WorkItem[]>([]);
    const [hasFetched, setHasFetched] = useState(false);
    
    // Estado de UI
    const [activeTab, setActiveTab] = useState<'reports' | 'active'>('reports');
    const [selectedWorkItem, setSelectedWorkItem] = useState<WorkItem | null>(null);
    const [comments, setComments] = useState<Comment[]>([]);
    const [isModalLoading, setIsModalLoading] = useState<boolean>(false);
    const [modalError, setModalError] = useState<string | null>(null);

    const fetchInitialItems = useCallback(async (details: { pat: string, orgName: string, projectName: string, rememberMe: boolean }) => {
        const { pat: token, orgName: name, projectName: project, rememberMe } = details;
        
        if (rememberMe) {
            localStorage.setItem('azureDevOpsCreds', JSON.stringify({ pat: token, orgName: name, projectName: project }));
        } else {
            localStorage.removeItem('azureDevOpsCreds');
        }

        setIsLoading(true);
        setError(null);
        setPat(token);
        setOrgName(name);
        setProjectName(project);
        
        try {
            const orgUrl = `https://dev.azure.com/${name}`;
            const items = await getInitialWorkItems(token, orgUrl, project);
            setWorkItems(items);
            setHasFetched(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Ocurrió un error desconocido.');
            setPat(''); 
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        const savedData = localStorage.getItem('azureDevOpsCreds');
        if (savedData) {
            const { pat, orgName, projectName } = JSON.parse(savedData);
            if (pat && orgName && projectName) {
                setTimeout(() => fetchInitialItems({ pat, orgName, projectName, rememberMe: true }), 0);
            }
        }
    }, [fetchInitialItems]);

    const handleShowDetails = useCallback(async (item: WorkItem) => {
        setSelectedWorkItem(item);
        setIsModalLoading(true);
        setModalError(null);
        setComments([]);
        try {
            const orgUrl = `https://dev.azure.com/${orgName}`;
            const fetchedComments = await getWorkItemComments(pat, orgUrl, projectName, item.id);
            setComments(fetchedComments);
        } catch (err) {
            setModalError(err instanceof Error ? err.message : 'Error al cargar los comentarios.');
        } finally {
            setIsModalLoading(false);
        }
    }, [pat, orgName, projectName]);

    const handleCloseModal = () => {
        setSelectedWorkItem(null);
        setComments([]);
    };

    const handleReset = () => {
        setHasFetched(false);
        setWorkItems([]);
        setPat('');
        localStorage.removeItem('azureDevOpsCreds');
    };

    return (
        <div className="min-h-screen text-light-text dark:text-dark-text p-4 sm:p-6 md:p-8 bg-light-bg dark:bg-dark-bg transition-colors duration-300">
            <div className="max-w-7xl mx-auto">
                <header className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-brand-primary">
                            Gestor de Tickets Azure DevOps
                        </h1>
                        {hasFetched && (
                            <p className="text-sm text-gray-500 mt-1">Proyecto: {projectName}</p>
                        )}
                    </div>
                     {hasFetched && (
                        <div className="flex gap-3">
                            <button
                                onClick={() => fetchInitialItems({ pat, orgName, projectName, rememberMe: true })}
                                className="bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 font-bold py-2 px-4 rounded-lg transition-colors text-sm"
                            >
                                🔄 Refrescar
                            </button>
                            <button
                                onClick={handleReset}
                                className="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-4 rounded-lg transition-colors duration-200 text-sm"
                            >
                                Salir
                            </button>
                        </div>
                    )}
                </header>

                {!hasFetched ? (
                    <PatInput onSubmit={fetchInitialItems} isLoading={isLoading} error={error} />
                ) : (
                    <>
                        {/* Tabs de Navegación */}
                        <div className="flex border-b border-gray-200 dark:border-gray-700 mb-6">
                            <button
                                className={`py-2 px-6 font-semibold text-sm sm:text-base border-b-2 transition-colors ${
                                    activeTab === 'reports'
                                        ? 'border-brand-primary text-brand-primary'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                                }`}
                                onClick={() => setActiveTab('reports')}
                            >
                                📊 Reportes y Métricas
                            </button>
                            <button
                                className={`py-2 px-6 font-semibold text-sm sm:text-base border-b-2 transition-colors ${
                                    activeTab === 'active'
                                        ? 'border-brand-primary text-brand-primary'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                                }`}
                                onClick={() => setActiveTab('active')}
                            >
                                📋 Mis Tickets Activos
                            </button>
                        </div>

                        {/* Contenido */}
                        {activeTab === 'reports' ? (
                            <ReportsView workItems={workItems} />
                        ) : (
                            <ActiveTicketList 
                                workItems={workItems} 
                                onShowDetails={handleShowDetails}
                                pat={pat}
                                orgName={orgName}
                            />
                        )}
                    </>
                )}
            </div>

            {selectedWorkItem && (
                <WorkItemDetailModal
                    item={selectedWorkItem}
                    comments={comments}
                    isLoading={isModalLoading}
                    error={modalError}
                    onClose={handleCloseModal}
                />
            )}
        </div>
    );
};

export default App;
