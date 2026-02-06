import React from 'react';
import { Database } from 'lucide-react';

export function LoginScreen({ loginUser, setLoginUser, loginPass, setLoginPass, loginError, handleLogin }) {
  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 py-8">
      <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-md border-t-4 border-blue-600">
        <div className="text-center mb-6 sm:mb-8">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800">InsightFlow <span className="text-blue-600">Z</span></h1>
          <p className="text-slate-500 text-sm mt-1">Estrategias de Liberación</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Usuario SAP</label>
            <input type="text" value={loginUser} onChange={e => setLoginUser(e.target.value)} className="w-full p-3.5 min-h-[48px] border rounded-xl bg-slate-50 outline-none focus:ring-2 focus:ring-blue-500 touch-manipulation" placeholder="ej. sol.fung" autoComplete="username" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Contraseña</label>
            <input type="password" value={loginPass} onChange={e => setLoginPass(e.target.value)} className="w-full p-3.5 min-h-[48px] border rounded-xl bg-slate-50 outline-none focus:ring-2 focus:ring-blue-500 touch-manipulation" placeholder="••••••••" autoComplete="current-password" />
          </div>
          {loginError && <div className="text-red-500 text-sm font-bold bg-red-50 p-3 rounded-lg">{loginError}</div>}
          <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 min-h-[52px] rounded-xl flex justify-center items-center gap-2 touch-manipulation active:scale-[0.98]">Ingresar al Sistema</button>
        </form>
      </div>
    </div>
  );
}
