import React from 'react';
import { Card } from '../components';

export function PlanView({ planData }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="p-3 md:p-4 border-b bg-slate-50 font-bold text-slate-700 text-sm md:text-base">Planificación Mensual (Resumen)</div>
      <div className="overflow-x-auto -mx-4 sm:mx-0">
        <table className="w-full text-xs md:text-sm text-left min-w-[400px]">
          <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
            <tr>
              <th className="p-2 md:p-3">Cliente</th>
              <th className="p-2 md:p-3 text-center">Ene (Ped)</th>
              <th className="p-3 text-center">Ene (Proy)</th>
              <th className="p-3 text-center">Feb (Ped)</th>
              <th className="p-3 text-center">Feb (Proy)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {planData.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50 transition-colors">
                <td className="p-2 md:p-3 font-medium text-slate-800">{row.cliente}</td>
                <td className="p-3 text-center bg-orange-50 text-orange-700 font-mono font-bold">{row.ene_pedido}</td>
                <td className="p-3 text-center text-slate-500 font-mono">{row.ene_proy}</td>
                <td className="p-3 text-center bg-orange-50 text-orange-700 font-mono font-bold">{row.feb_pedido}</td>
                <td className="p-3 text-center text-slate-500 font-mono">{row.feb_proy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
