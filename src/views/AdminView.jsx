import React, { useEffect, useMemo, useState } from 'react';
import { Shield, Users, ClipboardList, Database } from 'lucide-react';
import { api, supabase } from '../config/api';
import { ESTADOS } from '../config/constants';
import { Card } from '../components';

const ADMIN_ESTADOS = [
  ESTADOS.Z000,
  ESTADOS.Z001,
  ESTADOS.Z002,
  ESTADOS.Z003,
  ESTADOS.LIBERADO_TEJ,
  ESTADOS.LIBERADO_TINT,
  ESTADOS.LIBERADO,
  ESTADOS.RECHAZADO,
  ESTADOS.ELIMINADO_ERP
];

const USER_ROLES = ['PCP', 'TEXTIL', 'GERENCIA', 'PLANTA', 'ADMIN'];
const USER_LIBERACION = ['', 'TEJ', 'TINT', 'AMBOS'];

function safeJsonArray(v) {
  if (Array.isArray(v)) return v;
  if (!v) return [];
  try {
    const parsed = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function getPedidoIds(p) {
  if (Array.isArray(p?.items) && p.items.length) {
    return p.items.map((it) => it.id_unico).filter(Boolean);
  }
  if (p?.id_unico) return [p.id_unico];
  return [];
}

export function AdminView({ pedidos, loadPedidos }) {
  const [activeTab, setActiveTab] = useState('pedidos');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [usuarios, setUsuarios] = useState([]);
  const [timelineRows, setTimelineRows] = useState([]);
  const [stats, setStats] = useState({
    totalMaestro: 0,
    totalGestion: 0,
    eliminados: 0,
    ultimoSync: null,
    porEstado: {}
  });

  const [logUserFilter, setLogUserFilter] = useState('');
  const [logActionFilter, setLogActionFilter] = useState('');
  const [newUser, setNewUser] = useState({
    username: '',
    password: '',
    nombre: '',
    role: 'PCP',
    liberacion_tipo: '',
    activo: true
  });

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const [resUsers, gsRes, maestroCountRes, gestionCountRes, ultimoSyncRes] = await Promise.all([
        api.getUsuarios(),
        supabase.from('gestion_status').select('*'),
        supabase.from('maestro_pedidos').select('*', { count: 'exact', head: true }),
        supabase.from('gestion_status').select('*', { count: 'exact', head: true }),
        supabase
          .from('maestro_pedidos')
          .select('fecha_ultimo_sync')
          .order('fecha_ultimo_sync', { ascending: false })
          .limit(1)
      ]);

      if (resUsers?.success) setUsuarios(resUsers.data || []);

      const gestionRows = gsRes.data || [];
      const eventos = gestionRows.flatMap((r) => {
        const baseEstado = r.estado_flujo || '';
        const basePedido = r.id_unico || '';
        return safeJsonArray(r.timeline).map((ev) => ({
          fecha: ev?.fecha || '',
          usuario: ev?.user || '',
          accion: ev?.accion || '',
          pedido: basePedido,
          estado: baseEstado
        }));
      });

      eventos.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
      setTimelineRows(eventos.slice(0, 200));

      const porEstado = {};
      for (const r of gestionRows) {
        const key = String(r.estado_flujo || 'SIN_ESTADO');
        porEstado[key] = (porEstado[key] || 0) + 1;
      }

      setStats({
        totalMaestro: maestroCountRes.count || 0,
        totalGestion: gestionCountRes.count || 0,
        eliminados: porEstado[ESTADOS.ELIMINADO_ERP] || 0,
        ultimoSync: ultimoSyncRes.data?.[0]?.fecha_ultimo_sync || null,
        porEstado
      });
    } catch (e) {
      console.error(e);
      alert(`Error cargando Admin: ${e.message || e}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleForzarEstado = async (pedido, newEstado) => {
    const ids = getPedidoIds(pedido);
    if (!ids.length) return;
    setActionLoading(true);
    try {
      const timeline = safeJsonArray(pedido.Timeline ?? pedido.timeline);
      const updates = {
        EstadoFlujo: newEstado,
        Timeline: [
          ...timeline,
          { fecha: new Date().toLocaleString('es-PE'), user: 'admin', accion: `ADMIN override → ${newEstado}` }
        ]
      };
      await Promise.all(ids.map((id) => api.updateStatus(id, updates)));
      await loadPedidos();
    } catch (e) {
      console.error(e);
      alert(`No se pudo forzar estado: ${e.message || e}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetZ000 = async (pedido) => {
    if (!window.confirm('¿Resetear este pedido a PENDIENTE_Z000 y limpiar aprobadores?')) return;
    const ids = getPedidoIds(pedido);
    if (!ids.length) return;
    setActionLoading(true);
    try {
      const timeline = safeJsonArray(pedido.Timeline ?? pedido.timeline);
      const updates = {
        EstadoFlujo: ESTADOS.Z000,
        Aprobador_Z000: null,
        Aprobador_Z001: null,
        Aprobador_Z002: null,
        Receptor_Z003: null,
        Receptor_Z003_Tej: null,
        Receptor_Z003_Tint: null,
        Timeline: [
          ...timeline,
          { fecha: new Date().toLocaleString('es-PE'), user: 'admin', accion: 'ADMIN reset Z000' }
        ]
      };
      await Promise.all(ids.map((id) => api.updateStatus(id, updates)));
      await loadPedidos();
    } catch (e) {
      console.error(e);
      alert(`No se pudo resetear: ${e.message || e}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleEliminarPedido = async (pedido) => {
    if (!window.confirm('¿Marcar este pedido como ELIMINADO_ERP?')) return;
    const ids = getPedidoIds(pedido);
    if (!ids.length) return;
    setActionLoading(true);
    try {
      const timeline = safeJsonArray(pedido.Timeline ?? pedido.timeline);
      const updates = {
        EstadoFlujo: ESTADOS.ELIMINADO_ERP,
        Timeline: [
          ...timeline,
          { fecha: new Date().toLocaleString('es-PE'), user: 'admin', accion: 'ADMIN eliminado ERP' }
        ]
      };
      await Promise.all(ids.map((id) => api.updateStatus(id, updates)));
      await loadPedidos();
    } catch (e) {
      console.error(e);
      alert(`No se pudo eliminar: ${e.message || e}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleActivo = async (u) => {
    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('usuarios')
        .update({ activo: !u.activo })
        .eq('username', u.username);
      if (error) throw error;
      await fetchAdminData();
    } catch (e) {
      console.error(e);
      alert(`No se pudo actualizar activo: ${e.message || e}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRoleChange = async (u, newRole) => {
    setActionLoading(true);
    try {
      const { error } = await supabase
        .from('usuarios')
        .update({ role: newRole })
        .eq('username', u.username);
      if (error) throw error;
      await fetchAdminData();
    } catch (e) {
      console.error(e);
      alert(`No se pudo actualizar rol: ${e.message || e}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateUser = async () => {
    if (!newUser.username || !newUser.password || !newUser.nombre || !newUser.role) {
      alert('Completa username, password, nombre y role');
      return;
    }
    setActionLoading(true);
    try {
      const { error } = await supabase.from('usuarios').insert(newUser);
      if (error) throw error;
      setNewUser({
        username: '',
        password: '',
        nombre: '',
        role: 'PCP',
        liberacion_tipo: '',
        activo: true
      });
      await fetchAdminData();
    } catch (e) {
      console.error(e);
      alert(`No se pudo crear usuario: ${e.message || e}`);
    } finally {
      setActionLoading(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return timelineRows.filter((r) => {
      const okUser = !logUserFilter || String(r.usuario || '').toLowerCase().includes(logUserFilter.toLowerCase());
      const okAction = !logActionFilter || String(r.accion || '').toLowerCase().includes(logActionFilter.toLowerCase());
      return okUser && okAction;
    });
  }, [timelineRows, logUserFilter, logActionFilter]);

  const tabs = [
    { id: 'pedidos', label: 'Pedidos', icon: Shield },
    { id: 'usuarios', label: 'Usuarios', icon: Users },
    { id: 'logs', label: 'Log del sistema', icon: ClipboardList },
    { id: 'db', label: 'Base de datos', icon: Database }
  ];

  if (loading) {
    return <div className="text-sm font-semibold text-slate-600 animate-pulse">Cargando panel admin...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 ${
              activeTab === id ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {actionLoading && (
        <div className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-2 rounded-lg">
          Procesando cambios admin...
        </div>
      )}

      {activeTab === 'pedidos' && (
        <Card className="overflow-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="p-2 text-left">id_unico</th>
                <th className="p-2 text-left">CodPedido</th>
                <th className="p-2 text-left">NombreCliente</th>
                <th className="p-2 text-left">EstadoFlujo</th>
                <th className="p-2 text-left">DestinoArea</th>
                <th className="p-2 text-left">SubEstadoTej</th>
                <th className="p-2 text-left">SubEstadoTint</th>
                <th className="p-2 text-left">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map((p) => (
                <tr key={p.id_unico || p.CodPedido} className="border-b border-slate-100 align-top">
                  <td className="p-2">{p.id_unico || p.items?.[0]?.id_unico || '-'}</td>
                  <td className="p-2">{p.CodPedido || p.codPedido}</td>
                  <td className="p-2">{p.NombreCliente || p.cliente || '-'}</td>
                  <td className="p-2">{p.EstadoFlujo || p.estadoFlujo || '-'}</td>
                  <td className="p-2">{p.DestinoArea || p.destinoArea || '-'}</td>
                  <td className="p-2">{p.SubEstadoTej || p.subEstadoTej || '-'}</td>
                  <td className="p-2">{p.SubEstadoTint || p.subEstadoTint || '-'}</td>
                  <td className="p-2">
                    <div className="flex flex-col gap-1 min-w-[200px]">
                      <select
                        className="border border-slate-300 rounded px-2 py-1"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleForzarEstado(p, e.target.value);
                        }}
                      >
                        <option value="">Forzar estado...</option>
                        {ADMIN_ESTADOS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        className="px-2 py-1 rounded bg-amber-100 text-amber-800 border border-amber-200"
                        onClick={() => handleResetZ000(p)}
                      >
                        Reset Z000
                      </button>
                      <button
                        className="px-2 py-1 rounded bg-red-100 text-red-700 border border-red-200"
                        onClick={() => handleEliminarPedido(p)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {activeTab === 'usuarios' && (
        <div className="space-y-3">
          <Card className="space-y-2">
            <h3 className="text-sm font-bold">Nuevo usuario</h3>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
              <input className="border rounded px-2 py-1" placeholder="username" value={newUser.username} onChange={(e) => setNewUser((v) => ({ ...v, username: e.target.value }))} />
              <input className="border rounded px-2 py-1" placeholder="password" value={newUser.password} onChange={(e) => setNewUser((v) => ({ ...v, password: e.target.value }))} />
              <input className="border rounded px-2 py-1" placeholder="nombre" value={newUser.nombre} onChange={(e) => setNewUser((v) => ({ ...v, nombre: e.target.value }))} />
              <select className="border rounded px-2 py-1" value={newUser.role} onChange={(e) => setNewUser((v) => ({ ...v, role: e.target.value }))}>
                {USER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select className="border rounded px-2 py-1" value={newUser.liberacion_tipo} onChange={(e) => setNewUser((v) => ({ ...v, liberacion_tipo: e.target.value }))}>
                {USER_LIBERACION.map((r) => <option key={r || 'none'} value={r}>{r || 'SIN TIPO'}</option>)}
              </select>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!!newUser.activo} onChange={(e) => setNewUser((v) => ({ ...v, activo: e.target.checked }))} /> Activo</label>
            </div>
            <button className="px-3 py-1 rounded bg-blue-600 text-white text-sm" onClick={handleCreateUser}>Guardar usuario</button>
          </Card>

          <Card className="overflow-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 text-left">username</th>
                  <th className="p-2 text-left">nombre</th>
                  <th className="p-2 text-left">role</th>
                  <th className="p-2 text-left">liberacion_tipo</th>
                  <th className="p-2 text-left">activo</th>
                  <th className="p-2 text-left">acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.username} className="border-b border-slate-100">
                    <td className="p-2">{u.username}</td>
                    <td className="p-2">{u.nombre}</td>
                    <td className="p-2">
                      <select className="border rounded px-2 py-1" value={u.role || ''} onChange={(e) => handleRoleChange(u, e.target.value)}>
                        {USER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="p-2">{u.liberacion_tipo || '-'}</td>
                    <td className="p-2">{u.activo ? 'SI' : 'NO'}</td>
                    <td className="p-2">
                      <button className="px-2 py-1 rounded bg-slate-100 border border-slate-200" onClick={() => handleToggleActivo(u)}>
                        {u.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {activeTab === 'logs' && (
        <Card className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <input
              className="border rounded px-2 py-1"
              placeholder="Filtrar por usuario"
              value={logUserFilter}
              onChange={(e) => setLogUserFilter(e.target.value)}
            />
            <input
              className="border rounded px-2 py-1"
              placeholder="Filtrar por acción"
              value={logActionFilter}
              onChange={(e) => setLogActionFilter(e.target.value)}
            />
          </div>
          <div className="overflow-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 text-left">fecha</th>
                  <th className="p-2 text-left">usuario</th>
                  <th className="p-2 text-left">acción</th>
                  <th className="p-2 text-left">pedido</th>
                  <th className="p-2 text-left">estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((r, idx) => (
                  <tr key={`${r.pedido}-${idx}`} className="border-b border-slate-100">
                    <td className="p-2">{r.fecha || '-'}</td>
                    <td className="p-2">{r.usuario || '-'}</td>
                    <td className="p-2">{r.accion || '-'}</td>
                    <td className="p-2">{r.pedido || '-'}</td>
                    <td className="p-2">{r.estado || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === 'db' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Card><div className="text-xs text-slate-500">Total maestro_pedidos</div><div className="text-2xl font-bold">{stats.totalMaestro}</div></Card>
            <Card><div className="text-xs text-slate-500">Total gestion_status</div><div className="text-2xl font-bold">{stats.totalGestion}</div></Card>
            <Card><div className="text-xs text-slate-500">ELIMINADO_ERP</div><div className="text-2xl font-bold">{stats.eliminados}</div></Card>
          </div>
          <Card>
            <div className="text-sm font-semibold mb-2">Pedidos por EstadoFlujo</div>
            <table className="min-w-full text-xs">
              <thead className="bg-slate-100">
                <tr><th className="p-2 text-left">Estado</th><th className="p-2 text-left">Cantidad</th></tr>
              </thead>
              <tbody>
                {Object.entries(stats.porEstado).map(([k, v]) => (
                  <tr key={k} className="border-b border-slate-100">
                    <td className="p-2">{k}</td>
                    <td className="p-2">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500">Último sync</div>
              <div className="font-semibold">{stats.ultimoSync || 'Sin datos'}</div>
            </div>
            <button
              className="px-3 py-2 rounded bg-blue-600 text-white text-sm"
              onClick={() => alert('Corre el script PowerShell manualmente')}
            >
              Forzar sync manual
            </button>
          </Card>
        </div>
      )}
    </div>
  );
}
