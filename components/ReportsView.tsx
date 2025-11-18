
import React, { useMemo } from 'react';
import { type WorkItem } from '../types';
import { PieChart } from './PieChart';
import { AnimatedCounter } from './AnimatedCounter';

interface ReportsViewProps {
    workItems: WorkItem[];
}

const getDaysDifference = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
};

export const ReportsView: React.FC<ReportsViewProps> = ({ workItems }) => {
    
    const stats = useMemo(() => {
        const clientCounts: Record<string, number> = {};
        const typeCounts: Record<string, number> = {};
        let totalAge = 0;
        let ticketsWithAge = 0;
        let totalEstimated = 0;
        let totalInvested = 0;

        workItems.forEach(item => {
            // Por Cliente
            const client = item.fields['Custom.Cliente'] || 'Sin Cliente Asignado';
            clientCounts[client] = (clientCounts[client] || 0) + 1;

            // Por Tipo de Tarea (o WorkItemType si no existe el custom)
            const type = item.fields['Custom.TipoTarea'] || item.fields['System.WorkItemType'];
            typeCounts[type] = (typeCounts[type] || 0) + 1;

            // Edad promedio
            const age = getDaysDifference(item.fields['System.CreatedDate']);
            totalAge += age;
            ticketsWithAge++;

            // Horas
            totalEstimated += (item.fields['Custom.HorasEstimadas'] || 0);
            totalInvested += (item.investedHours || 0);
        });

        const avgAge = ticketsWithAge > 0 ? Math.round(totalAge / ticketsWithAge) : 0;

        // Preparar datos para gráficas
        const clientData = Object.entries(clientCounts).map(([label, value], index) => ({
            label,
            value,
            color: `hsl(${index * 137.508}, 50%, 50%)` // Generador de colores hash-like
        })).sort((a, b) => b.value - a.value);

        const typeData = Object.entries(typeCounts).map(([label, value], index) => ({
            label,
            value,
            color: `hsl(${index * 60 + 20}, 70%, 50%)` 
        }));

        return {
            total: workItems.length,
            avgAge,
            totalEstimated,
            totalInvested,
            clientData,
            typeData
        };
    }, [workItems]);

    return (
        <div className="space-y-8 animate-fade-in pb-10">
            {/* KPIs Principales */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-light-card dark:bg-dark-card p-5 rounded-xl shadow-md border-b-4 border-brand-primary">
                    <h3 className="text-gray-500 dark:text-gray-400 text-xs uppercase font-bold tracking-wider">Tickets Activos</h3>
                    <div className="text-3xl font-bold text-gray-800 dark:text-gray-100 mt-2">
                        <AnimatedCounter value={stats.total} />
                    </div>
                </div>
                <div className="bg-light-card dark:bg-dark-card p-5 rounded-xl shadow-md border-b-4 border-yellow-500">
                    <h3 className="text-gray-500 dark:text-gray-400 text-xs uppercase font-bold tracking-wider">Antigüedad Promedio</h3>
                    <div className="text-3xl font-bold text-gray-800 dark:text-gray-100 mt-2">
                        <AnimatedCounter value={stats.avgAge} /> <span className="text-lg font-normal text-gray-500">días</span>
                    </div>
                </div>
                 <div className="bg-light-card dark:bg-dark-card p-5 rounded-xl shadow-md border-b-4 border-blue-500">
                    <h3 className="text-gray-500 dark:text-gray-400 text-xs uppercase font-bold tracking-wider">Horas Estimadas</h3>
                    <div className="text-3xl font-bold text-gray-800 dark:text-gray-100 mt-2">
                        <AnimatedCounter value={stats.totalEstimated} /> <span className="text-lg font-normal text-gray-500">h</span>
                    </div>
                </div>
                 <div className="bg-light-card dark:bg-dark-card p-5 rounded-xl shadow-md border-b-4 border-green-500">
                    <h3 className="text-gray-500 dark:text-gray-400 text-xs uppercase font-bold tracking-wider">Horas Invertidas (Líneas)</h3>
                    <div className="text-3xl font-bold text-gray-800 dark:text-gray-100 mt-2">
                        <AnimatedCounter value={stats.totalInvested} /> <span className="text-lg font-normal text-gray-500">h</span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Por Cliente */}
                <div className="bg-light-card dark:bg-dark-card p-6 rounded-xl shadow-md flex flex-col">
                    <h3 className="font-bold text-lg mb-6 border-b dark:border-gray-700 pb-2">Tickets por Cliente</h3>
                    <div className="flex-1 flex flex-col justify-center">
                        {stats.clientData.length > 0 ? (
                            <>
                                <PieChart data={stats.clientData} size={240} />
                                <div className="mt-6 max-h-60 overflow-y-auto custom-scrollbar pr-2 space-y-1">
                                    {stats.clientData.map(d => (
                                        <div key={d.label} className="flex justify-between text-xs p-2 hover:bg-gray-50 dark:hover:bg-gray-700 rounded border-b border-gray-100 dark:border-gray-800 last:border-0">
                                            <span className="flex items-center font-medium"><span className="w-2.5 h-2.5 rounded-full mr-2" style={{backgroundColor: d.color}}></span>{d.label}</span>
                                            <span className="font-bold bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">{d.value}</span>
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : (
                            <p className="text-center text-gray-500 py-10">No hay datos suficientes.</p>
                        )}
                    </div>
                </div>

                {/* Por Tipo */}
                <div className="bg-light-card dark:bg-dark-card p-6 rounded-xl shadow-md">
                    <h3 className="font-bold text-lg mb-6 border-b dark:border-gray-700 pb-2">Distribución por Tipo de Tarea</h3>
                    {stats.typeData.length > 0 ? (
                        <PieChart data={stats.typeData} size={240} />
                    ) : (
                        <p className="text-center text-gray-500 py-10">No hay datos suficientes.</p>
                    )}
                </div>
            </div>
        </div>
    );
};
