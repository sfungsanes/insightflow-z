import React from 'react';
import { BarChart3, Zap } from 'lucide-react';
import { Card } from '../components';
import { ESTADOS } from '../config/constants';

export function DashboardView({ user, roleInfo, pedidos }) {
  return (
    <div className="space-y-4 md:space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {[
          { id: 'Z000', label: 'PCP', color: 'border-blue-500', text: 'text-blue-600' },
          { id: 'Z001', label: 'Textil', color: 'border-purple-500', text: 'text-purple-600' },
          { id: 'Z002', label: 'Gerencia', color: 'border-indigo-500', text: 'text-indigo-600' },
          { id: 'Z003', label: 'Planta', color: 'border-emerald-500', text: 'text-emerald-600' }
        ].map((level) => {
          // Z000 incluye órdenes modificadas (backend v5.0: se tratan como Z000 para re-aprobación)
          const subset = pedidos.filter((p) => {
            const est = p.ordenModificada ? 'PENDIENTE_Z000' : (p.estadoFlujo || p.EstadoFlujo);
            return est === `PENDIENTE_${level.id}`;
          });
          const meters = subset.reduce((a, b) => a + (b.totalMetros ?? Number(b.metros || 0)), 0);
          return (
            <Card key={level.id} className={`border-l-4 ${level.color}`}>
              <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pendiente {level.label}</div>
              <div className="text-3xl font-black text-slate-800 my-2">{subset.length}</div>
              <div className={`text-sm font-bold ${level.text}`}>{meters.toLocaleString()} m</div>
            </Card>
          );
        })}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        <Card className="h-96 flex flex-col">
          <h3 className="font-bold mb-4 flex gap-2 text-slate-700"><BarChart3 size={20} /> Resumen por Estado</h3>
          <div className="flex-1 overflow-y-auto space-y-2 pr-2">
            {Object.values(ESTADOS).filter((st) => st !== ESTADOS.ELIMINADO_ERP).map((st) => {
              const subset = pedidos.filter((p) => {
                const est = p.ordenModificada ? ESTADOS.Z000 : (p.estadoFlujo || p.EstadoFlujo);
                return est === st;
              });
              if (subset.length === 0) return null;
              return (
                <div key={st} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span className="text-sm font-medium text-slate-700">{st.replace(/_/g, ' ')}</span>
                  <span className="font-bold text-slate-800 bg-white px-2 py-1 rounded shadow-sm">{subset.length}</span>
                </div>
              );
            })}
          </div>
        </Card>
        <Card className="bg-gradient-to-br from-slate-800 to-slate-900 text-white flex flex-col justify-between">
          <div>
            <h3 className="font-bold mb-4 flex gap-2"><Zap size={20} /> Actividad Reciente</h3>
            <p className="text-slate-300">Usuario: <span className="font-bold text-white">{user.name}</span></p>
            <p className="text-slate-300">Rol: <span className="font-bold text-white">{roleInfo.label}</span></p>
          </div>
          <div className="mt-8 p-4 bg-white/10 rounded-lg border border-white/10">
            <div className="text-3xl font-bold text-white">{pedidos.length}</div>
            <div className="text-xs uppercase tracking-wider opacity-70">Total Pedidos</div>
          </div>
        </Card>
      </div>
    </div>
  );
}
