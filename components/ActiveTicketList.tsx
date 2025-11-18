
import React, { useState, useEffect } from 'react';
import { type WorkItem } from '../types';
import { getWorkItemDetails } from '../services/azureDevopsService';

interface ActiveTicketListProps {
    workItems: WorkItem[];
    onShowDetails: (item: WorkItem) => void;
    pat: string;
    orgName: string;
}

const getPriorityLabel = (priority: number | undefined) => {
    if (priority === 1) return { label: 'Crítica', color: 'text-red-600 bg-red-100 dark:bg-red-900/30 dark:text-red-300' };
    if (priority === 2) return { label: 'Alta', color: 'text-orange-600 bg-orange-100 dark:bg-orange-900/30 dark:text-orange-300' };
    return { label: 'Normal', color: 'text-gray-600 bg-gray-100 dark:bg-gray-700 dark:text-gray-300' };
};

const getDaysDifference = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
};

// Componente interno para cargar bugs relacionados
const RelatedBugs: React.FC<{ links: string[]; pat: string; orgName: string }> = ({ links, pat, orgName }) => {
    const [bugs, setBugs] = useState<WorkItem[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fetchBugs = async () => {
            if (links.length === 0) return;
            setLoading(true);
            try {
                const ids = links.map(url => parseInt(url.split('/').pop()!, 10));
                const details = await getWorkItemDetails(pat, `https://dev.azure.com/${orgName}`, ids);
                setBugs(details.filter(d => d.fields['System.WorkItemType'] === 'Bug'));
            } catch (e) {
                console.error("Error fetching related bugs", e);
            } finally {
                setLoading(false);
            }
        };
        fetchBugs();
    }, [links, pat, orgName]);

    if (links.length === 0 || (!loading && bugs.length === 0)) return null;

    return (
        <div className="mt-3 pt-3 border-t border-dashed border-gray-300 dark:border-gray-600">
            <p className="text-xs font-bold text-red-500 mb-2 uppercase tracking-wide flex items-center gap-2">
                {loading && <span className="animate-spin h-3 w-3 border-2 border-red-500 rounded-full border-t-transparent"></span>}
                Bugs Relacionados
            </p>
            <div className="space-y-2">
                {bugs.map(bug => (
                    <div key={bug.id} className="flex items-center justify-between bg-red-50 dark:bg-red-900/20 p-2 rounded text-xs border border-red-100 dark:border-red-900/30">
                        <span className="font-medium truncate max-w-[70%] text-red-800 dark:text-red-200">#{bug.id} - {bug.fields['System.Title']}</span>
                        <span className="px-1.5 py-0.5 bg-white dark:bg-dark-card rounded shadow-sm text-gray-600 dark:text-gray-300 text-[10px]">{bug.fields['System.State']}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export const ActiveTicketList: React.FC<ActiveTicketListProps> = ({ workItems, onShowDetails, pat, orgName }) => {
    const [filterText, setFilterText] = useState('');
    const [clientFilter, setClientFilter] = useState('all');

    const clients = [...new Set(workItems.map(i => i.fields['Custom.Cliente']).filter(Boolean))].sort();

    const filtered = workItems.filter(item => {
        const matchesText = item.fields['System.Title'].toLowerCase().includes(filterText.toLowerCase()) || item.id.toString().includes(filterText);
        const matchesClient = clientFilter === 'all' || item.fields['Custom.Cliente'] === clientFilter;
        return matchesText && matchesClient;
    });

    return (
        <div className="space-y-6 animate-fade-in pb-10">
            {/* Filtros */}
            <div className="flex flex-col md:flex-row gap-4 bg-light-card dark:bg-dark-card p-4 rounded-lg shadow-sm sticky top-0 z-10 border-b border-gray-100 dark:border-gray-700">
                <div className="flex-1">
                    <input 
                        type="text" 
                        placeholder="Buscar por título o ID..." 
                        className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-light-bg dark:bg-dark-bg focus:ring-2 focus:ring-brand-primary outline-none transition-all"
                        value={filterText}
                        onChange={e => setFilterText(e.target.value)}
                    />
                </div>
                <div className="md:w-1/3">
                    <select 
                        className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-light-bg dark:bg-dark-bg focus:ring-2 focus:ring-brand-primary outline-none"
                        value={clientFilter}
                        onChange={e => setClientFilter(e.target.value)}
                    >
                        <option value="all">Todos los Clientes</option>
                        {clients.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {filtered.map(item => {
                    const daysOpen = getDaysDifference(item.fields['System.CreatedDate']);
                    const isOld = daysOpen > 15;
                    const priority = getPriorityLabel(item.fields['Microsoft.VSTS.Common.Priority']);
                    const missingClient = !item.fields['Custom.Cliente'];
                    
                    // Horas
                    const estimated = item.fields['Custom.HorasEstimadas'] || 0;
                    const invested = item.investedHours || 0; // Calculado desde hijos 'Linea'
                    const percent = estimated > 0 ? Math.min((invested / estimated) * 100, 100) : 0;
                    const isOverBudget = estimated > 0 && invested > estimated;

                    // Enlaces relacionados
                    const relatedLinks = item.relations
                        ?.filter(r => r.rel === 'System.LinkTypes.Related')
                        .map(r => r.url) || [];

                    return (
                        <div 
                            key={item.id} 
                            onClick={() => onShowDetails(item)}
                            className="group relative bg-light-card dark:bg-dark-card p-5 rounded-xl shadow-sm hover:shadow-lg transition-all border-l-4 cursor-pointer flex flex-col gap-3"
                            style={{ borderLeftColor: isOld ? '#EF4444' : '#3B82F6' }}
                        >
                            <div className="flex flex-col md:flex-row justify-between gap-4">
                                {/* Columna Principal Info */}
                                <div className="flex-1">
                                    <div className="flex flex-wrap items-center gap-2 mb-2">
                                        <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${priority.color}`}>
                                            {priority.label}
                                        </span>
                                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                            {item.fields['System.WorkItemType']}
                                        </span>
                                        {item.fields['Custom.TipoTarea'] && (
                                             <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                                {item.fields['Custom.TipoTarea']}
                                            </span>
                                        )}
                                         <span className="text-xs text-gray-400 ml-auto md:ml-0">
                                            {new Date(item.fields['System.CreatedDate']).toLocaleDateString()} ({daysOpen}d)
                                        </span>
                                    </div>
                                    
                                    <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100 group-hover:text-brand-primary transition-colors mb-1">
                                        #{item.id} {item.fields['System.Title']}
                                    </h3>

                                    <div className="flex flex-wrap gap-3 text-sm text-gray-600 dark:text-gray-400 mt-2">
                                         {missingClient ? (
                                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-2 py-1 rounded border border-amber-200 dark:border-amber-800">
                                                ⚠️ Sin Cliente
                                            </span>
                                        ) : (
                                            <span className="flex items-center gap-1 font-medium">
                                                🏢 <span className="text-gray-900 dark:text-gray-200">{item.fields['Custom.Cliente']}</span>
                                            </span>
                                        )}
                                        
                                        {item.fields['Custom.Partner'] && (
                                            <span className="flex items-center gap-1">
                                                🤝 {item.fields['Custom.Partner']}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Columna Métricas y Estado */}
                                <div className="flex flex-col items-start md:items-end justify-between min-w-[180px] gap-3">
                                     <span className={`text-xs font-semibold px-2 py-1 rounded ${
                                         item.fields['System.State'] === 'Done' ? 'bg-green-100 text-green-800' :
                                         item.fields['System.State'] === 'In Progress' ? 'bg-blue-100 text-blue-800' :
                                         'bg-gray-100 text-gray-800'
                                     }`}>
                                        {item.fields['System.State']}
                                    </span>

                                    {/* Barra de Horas */}
                                    <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-lg p-2 border border-gray-200 dark:border-gray-600">
                                        <div className="flex justify-between text-[10px] font-semibold text-gray-500 dark:text-gray-400 mb-1 uppercase">
                                            <span>Invertido</span>
                                            <span>Estimado</span>
                                        </div>
                                        <div className="flex justify-between items-end mb-1">
                                            <span className={`text-sm font-bold ${isOverBudget ? 'text-red-500' : 'text-brand-primary'}`}>
                                                {invested}h
                                            </span>
                                            <span className="text-xs font-medium text-gray-400">
                                                / {estimated}h
                                            </span>
                                        </div>
                                        <div className="w-full h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full overflow-hidden">
                                            <div 
                                                className={`h-full rounded-full ${isOverBudget ? 'bg-red-500' : 'bg-brand-primary'}`} 
                                                style={{ width: `${percent}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            {/* Bugs Relacionados */}
                            <RelatedBugs links={relatedLinks} pat={pat} orgName={orgName} />
                        </div>
                    );
                })}
                {filtered.length === 0 && (
                    <div className="text-center py-12 text-gray-400 bg-light-card dark:bg-dark-card rounded-xl border border-dashed border-gray-300 dark:border-gray-700">
                        No se encontraron tickets con los filtros actuales.
                    </div>
                )}
            </div>
        </div>
    );
};
