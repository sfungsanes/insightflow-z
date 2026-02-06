import React from 'react';
import { ListChecks, Users } from 'lucide-react';
import { Card } from '../components';

export function AgendaView() {
  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white p-6 md:p-8 shadow-lg">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div><h2 className="text-2xl md:text-3xl font-black mb-2">Comité Semanal PCP</h2><p className="text-blue-100 text-sm md:text-base">Próxima sesión de revisión estratégica</p></div>
          <div className="text-center bg-white/10 p-4 rounded-lg backdrop-blur-sm border border-white/20 flex-shrink-0"><div className="text-3xl md:text-4xl font-bold">05</div><div className="text-xs md:text-sm uppercase tracking-wider">Febrero</div></div>
        </div>
      </Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <h3 className="font-bold mb-4 text-slate-700 flex gap-2"><ListChecks className="text-blue-600" /> Temas a Tratar</h3>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3 items-center p-2 bg-slate-50 rounded"><div className="w-2 h-2 rounded-full bg-red-500"></div> Revisión Stock Hilo 30/1</li>
            <li className="flex gap-3 items-center p-2 bg-slate-50 rounded"><div className="w-2 h-2 rounded-full bg-blue-500"></div> Prioridades Campaña Escolar</li>
          </ul>
        </Card>
        <Card>
          <h3 className="font-bold mb-4 text-slate-700 flex gap-2"><Users className="text-green-600" /> Participantes</h3>
          <div className="flex -space-x-2 py-4">
            {['SF', 'JV', 'RV', 'GG', 'MB'].map((initial, i) => (
              <div key={i} className="w-10 h-10 rounded-full bg-slate-200 border-2 border-white flex items-center justify-center text-xs font-bold text-slate-600 shadow-sm">{initial}</div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
