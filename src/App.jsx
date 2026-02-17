import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard, CheckSquare, Calendar, GitFork, MessageSquare, LogOut,
  Database, RefreshCw, Loader2, Menu, X
} from 'lucide-react';

import { USERS, ROLES, ESTADOS, APPROVERS_BY_ESTADO, DESTINO_AREA } from './config/constants';
import { api } from './config/api';
import { groupByCodPedido } from './utils/groupPedidos';
import {
  LoginScreen,
  DashboardView,
  BandejaView,
  PlanView,
  CascadeView,
  AgendaView
} from './views';

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  const [pedidos, setPedidos] = useState([]);
  const [planData, setPlanData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [selectedPedido, setSelectedPedido] = useState(null);

  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadData = async () => {
    setRefreshing(true);
    try {
      const [resP, resPlan] = await Promise.all([
        api.getPedidosCompletos(),
        api.getPlanificacion()
      ]);
      if (resP.success) setPedidos(groupByCodPedido(resP.pedidos || []));
      if (resPlan.success) setPlanData(resPlan.data || []);
    } catch (e) {
      console.error(e);
    }
    setRefreshing(false);
  };

  useEffect(() => {
    if (user) loadData();
  }, [user]);

  const handleLogin = (e) => {
    e.preventDefault();
    const u = loginUser.toLowerCase().trim();
    if (USERS[u] && (loginPass === 'Texcorp2026' || loginPass === 'Admin2026')) {
      setUser({ ...USERS[u], username: u });
      setView('dashboard');
      setLoginError('');
    } else {
      setLoginError('Credenciales incorrectas');
    }
  };

  // Estado efectivo: órdenes modificadas se tratan como Z000 para que Sol las re-apruebe (backend v5.0)
  const estado = (p) => (p && p.ordenModificada) ? ESTADOS.Z000 : (p?.estadoFlujo || p?.EstadoFlujo);
  // Backend puede enviar "Z000" o "PENDIENTE_Z000"; normalizar para comparaciones
  const esZ000 = (est) => { const s = String(est || '').trim().toUpperCase(); return s === 'PENDIENTE_Z000' || s === 'Z000'; };

  const canApprove = (pedido) => {
    if (!user) return false;
    const role = ROLES[USERS[user.username]?.role];
    if (!role) return false;
    if (role.nivel === 'ALL') return true;
    const est = estado(pedido);
    if (esZ000(est) && role.nivel === 'Z000') return true;
    if (est === ESTADOS.Z001 && role.nivel === 'Z001') return true;
    if (est === ESTADOS.Z002 && role.nivel === 'Z002') return true;
    if (role.nivel === 'Z003') {
      const destino = (pedido?.DestinoArea || pedido?.destinoArea || '').toUpperCase();
      const puedeTej = destino === '' || destino === DESTINO_AREA.TEJ || destino === DESTINO_AREA.AMBOS;
      const puedeTint = destino === '' || destino === DESTINO_AREA.TINT || destino === DESTINO_AREA.AMBOS;
      if (est === ESTADOS.Z003) {
        if (user.liberacionTipo === 'TEJ' && puedeTej) return true;
        if (user.liberacionTipo === 'TINT' && puedeTint) return true;
        if (!user.liberacionTipo && (puedeTej || puedeTint)) return true;
        return false;
      }
      if (est === ESTADOS.LIBERADO_TEJ && user.liberacionTipo === 'TINT' && puedeTint) return true;
      if (est === ESTADOS.LIBERADO_TINT && user.liberacionTipo === 'TEJ' && puedeTej) return true;
    }
    return false;
  };

  const norm = (s) => (s || '').toString().trim().toLowerCase();
  const isApprovedByMe = (pedido, field) => norm(pedido[field]) === norm(user?.name);

  const canRestoreRejected = (pedido) => {
    if (!user || !pedido) return false;
    const est = estado(pedido);
    if (est !== ESTADOS.RECHAZADO) return false;
    const role = USERS[user.username]?.role;
    return role === 'PCP' || role === 'ADMIN';
  };

  const canRollback = (pedido) => {
    if (!user || !pedido) return false;
    return (
      isApprovedByMe(pedido, 'Aprobador_Z000') ||
      isApprovedByMe(pedido, 'Aprobador_Z001') ||
      isApprovedByMe(pedido, 'Aprobador_Z002') ||
      isApprovedByMe(pedido, 'Receptor_Z003') ||
      isApprovedByMe(pedido, 'Receptor_Z003_Tej') ||
      isApprovedByMe(pedido, 'Receptor_Z003_Tint') ||
      isApprovedByMe(pedido, 'aprobador_Z000') ||
      isApprovedByMe(pedido, 'aprobador_Z001') ||
      isApprovedByMe(pedido, 'aprobador_Z002') ||
      isApprovedByMe(pedido, 'receptor_Z003') ||
      isApprovedByMe(pedido, 'receptor_Z003_Tej') ||
      isApprovedByMe(pedido, 'receptor_Z003_Tint')
    );
  };

  const executeAction = async (action, comment = '', delegateOptions = null, pcpOptions = null) => {
    if (!selectedPedido) return;
    const items = selectedPedido.items || [];
    if (items.length === 0) {
      alert('Pedido sin ítems');
      return;
    }
    setLoading(true);
    let nextStatus = estado(selectedPedido);
    const updates = {};
    let logText = '';
    const isAdminDelegating = delegateOptions && user?.role === 'ADMIN';
    const approverName = isAdminDelegating ? delegateOptions.approverName : user.name;
    const effectiveLiberacionTipo = isAdminDelegating ? (delegateOptions.liberacionTipo || user.liberacionTipo) : user.liberacionTipo;

    if (action === 'approve') {
      if (esZ000(nextStatus)) {
        nextStatus = ESTADOS.Z001;
        updates.Aprobador_Z000 = approverName;
        updates.DestinoArea = pcpOptions?.destinoArea || DESTINO_AREA.AMBOS;
        if (pcpOptions?.tipoPedido) updates.TipoPedidoPCP = pcpOptions.tipoPedido;
        // Crucial: al aprobar Z000→Z001 el backend limpia OrdenModificada; actualizar UI local
        updates.OrdenModificada = false;
        updates.ordenModificada = false;
        const destLabel = pcpOptions?.destinoArea === DESTINO_AREA.TEJ ? 'Tejeduría' : pcpOptions?.destinoArea === DESTINO_AREA.TINT ? 'Tintorería' : 'Ambos';
        logText = `Pre-Aprobado PCP (Z000) → Para ${destLabel}`;
      }
      else if (nextStatus === ESTADOS.Z001) { nextStatus = ESTADOS.Z002; updates.Aprobador_Z001 = approverName; logText = 'Aprobado Textil (Z001)'; }
      else if (nextStatus === ESTADOS.Z002) { nextStatus = ESTADOS.Z003; updates.Aprobador_Z002 = approverName; logText = 'Aprobado Gerencia (Z002)'; }
      else if (nextStatus === ESTADOS.Z003) {
        if (effectiveLiberacionTipo === 'TEJ') { nextStatus = ESTADOS.LIBERADO_TEJ; updates.Receptor_Z003_Tej = approverName; logText = 'Liberado Tejeduría (LIB TEJ)'; }
        else if (effectiveLiberacionTipo === 'TINT') { nextStatus = ESTADOS.LIBERADO_TINT; updates.Receptor_Z003_Tint = approverName; logText = 'Liberado Tintorería (LIB TINT)'; }
        else { nextStatus = ESTADOS.LIBERADO; updates.Receptor_Z003 = approverName; logText = 'Recepcionado Planta (Z003)'; }
      }
      else if (nextStatus === ESTADOS.LIBERADO_TEJ && effectiveLiberacionTipo === 'TINT') {
        nextStatus = ESTADOS.LIBERADO_TINT;
        updates.Receptor_Z003_Tint = approverName;
        logText = 'Liberado Tintorería (LIB TINT)';
      }
      else if (nextStatus === ESTADOS.LIBERADO_TINT && effectiveLiberacionTipo === 'TEJ') {
        nextStatus = ESTADOS.LIBERADO_TEJ;
        updates.Receptor_Z003_Tej = approverName;
        logText = 'Liberado Tejeduría (LIB TEJ)';
      }
      if (isAdminDelegating) logText += ` [por ${user.name}]`;
    } else if (action === 'reject') {
      nextStatus = ESTADOS.RECHAZADO;
      logText = `Rechazado por ${user.name}: ${comment}`;
      if (comment) updates.Motivo_Rechazo = comment;
    } else if (action === 'override') {
      nextStatus = ESTADOS.Z000;
      logText = `⚠️ OVERRIDE ADMIN: ${comment}`;
      updates.AdminOverrideUser = user.name;
    }

    updates.EstadoFlujo = nextStatus;
    const newEvent = { fecha: new Date().toLocaleDateString(), hora: new Date().toLocaleTimeString(), user: user.name, accion: logText, comment };
    const currentTimeline = selectedPedido.timeline && Array.isArray(selectedPedido.timeline) ? selectedPedido.timeline : [];
    updates.Timeline = [...currentTimeline, newEvent];

    const pedidosAnteriores = pedidos;
    const cod = selectedPedido.CodPedido || selectedPedido.codPedido;
    const updatedGroup = { ...selectedPedido, estadoFlujo: nextStatus, EstadoFlujo: nextStatus, timeline: updates.Timeline, Timeline: updates.Timeline, ...updates };
    setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? updatedGroup : p));
    setSelectedPedido(null);
    setLoading(false);
    setSyncing(true);
    alert('✅ Listo (sincronizando en segundo plano...)');

    try {
      await Promise.all(items.map((it) => api.updateStatus(it.id_unico, updates)));
    } catch (e) {
      console.error(e);
      setPedidos(pedidosAnteriores);
      alert('Error al sincronizar. Se revirtió el cambio.');
    } finally {
      setSyncing(false);
    }
  };

  /** Solo ADMIN: establecer el pedido en el estado que se desee (sin seguir el flujo normal). */
  const executeSetStatus = async (pedido, targetStatus, motivo = '') => {
    if (!pedido?.items?.length || user?.role !== 'ADMIN') return;
    const updates = {
      EstadoFlujo: targetStatus,
      AdminSetStatusUser: user.name,
      AdminSetStatusMotivo: motivo || ''
    };
    // Si el admin mueve fuera de Z000, limpiar OrdenModificada para que la UI muestre el nuevo estado
    if (targetStatus && !esZ000(targetStatus)) {
      updates.OrdenModificada = false;
      updates.ordenModificada = false;
    }
    const currentTimeline = pedido.timeline && Array.isArray(pedido.timeline) ? pedido.timeline : [];
    const logText = motivo
      ? `⚠️ ADMIN estableció estado a ${targetStatus} (${user.name}): ${motivo}`
      : `⚠️ ADMIN estableció estado a ${targetStatus} (${user.name})`;
    updates.Timeline = [...currentTimeline, { fecha: new Date().toLocaleDateString(), hora: new Date().toLocaleTimeString(), user: user.name, accion: logText, comment: motivo }];
    setLoading(true);
    setSyncing(true);
    const cod = pedido.CodPedido || pedido.codPedido;
    const pedidosAnteriores = pedidos;
    const updatedGroup = { ...pedido, estadoFlujo: targetStatus, EstadoFlujo: targetStatus, timeline: updates.Timeline, Timeline: updates.Timeline, ...updates };
    setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? updatedGroup : p));
    setSelectedPedido(null);
    setLoading(false);
    try {
      await Promise.all(pedido.items.map((it) => api.updateStatus(it.id_unico, updates)));
      alert('✅ Estado actualizado por Admin (sincronizando en segundo plano).');
    } catch (e) {
      console.error(e);
      setPedidos(pedidosAnteriores);
      alert('Error al sincronizar. Se revirtió el cambio.');
    } finally {
      setSyncing(false);
    }
  };

  const updateSubEstado = async (pedido, area, value) => {
    if (!pedido?.items?.length) return;
    const updates = area === 'TEJ' ? { SubEstadoTej: value } : { SubEstadoTint: value };
    setSyncing(true);
    try {
      await Promise.all(pedido.items.map((it) => api.updateStatus(it.id_unico, updates)));
      const cod = pedido.CodPedido || pedido.codPedido;
      setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? { ...p, ...updates } : p));
      if (selectedPedido && (selectedPedido.CodPedido === cod || selectedPedido.codPedido === cod)) {
        setSelectedPedido((prev) => ({ ...prev, ...updates }));
      }
    } catch (e) {
      console.error(e);
      alert('Error al actualizar sub-estado');
    } finally {
      setSyncing(false);
    }
  };

  const updateComentariosPCP = async (pedido, newArray) => {
    if (!pedido?.items?.length) return;
    const updates = { ComentariosPCP: JSON.stringify(newArray) };
    setSyncing(true);
    try {
      await Promise.all(pedido.items.map((it) => api.updateStatus(it.id_unico, updates)));
      const cod = pedido.CodPedido || pedido.codPedido;
      setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? { ...p, ComentariosPCP: newArray } : p));
      if (selectedPedido && (selectedPedido.CodPedido === cod || selectedPedido.codPedido === cod)) {
        setSelectedPedido((prev) => ({ ...prev, ComentariosPCP: newArray }));
      }
    } catch (e) {
      console.error(e);
      alert('Error al guardar comentario');
    } finally {
      setSyncing(false);
    }
  };

  const updateEnlacesPCP = async (pedido, newArray) => {
    if (!pedido?.items?.length) return;
    const updates = { EnlacesPCP: JSON.stringify(newArray) };
    setSyncing(true);
    try {
      await Promise.all(pedido.items.map((it) => api.updateStatus(it.id_unico, updates)));
      const cod = pedido.CodPedido || pedido.codPedido;
      setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? { ...p, EnlacesPCP: newArray } : p));
      if (selectedPedido && (selectedPedido.CodPedido === cod || selectedPedido.codPedido === cod)) {
        setSelectedPedido((prev) => ({ ...prev, EnlacesPCP: newArray }));
      }
    } catch (e) {
      console.error(e);
      alert('Error al guardar enlace');
    } finally {
      setSyncing(false);
    }
  };

  const updateDestinoArea = async (pedido, destinoArea, tipoPedido) => {
    if (!pedido?.items?.length) return;
    const updates = { DestinoArea: destinoArea };
    if (tipoPedido !== undefined) updates.TipoPedidoPCP = tipoPedido;
    setSyncing(true);
    try {
      await Promise.all(pedido.items.map((it) => api.updateStatus(it.id_unico, updates)));
      const cod = pedido.CodPedido || pedido.codPedido;
      setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? { ...p, ...updates } : p));
      if (selectedPedido && (selectedPedido.CodPedido === cod || selectedPedido.codPedido === cod)) {
        setSelectedPedido((prev) => ({ ...prev, ...updates }));
      }
    } catch (e) {
      console.error(e);
      alert('Error al guardar destino');
    } finally {
      setSyncing(false);
    }
  };

  const executeRollback = async (motivo = '') => {
    if (!selectedPedido) return;
    const items = selectedPedido.items || [];
    const p = selectedPedido;
    let newEstado = estado(selectedPedido);
    const updates = {};

    if (isApprovedByMe(p, 'Receptor_Z003_Tint') || isApprovedByMe(p, 'receptor_Z003_Tint')) {
      newEstado = ESTADOS.LIBERADO_TEJ;
      updates.Receptor_Z003_Tint = '';
    } else if (isApprovedByMe(p, 'Receptor_Z003_Tej') || isApprovedByMe(p, 'receptor_Z003_Tej')) {
      newEstado = (p.Receptor_Z003_Tint || p.receptor_Z003_Tint) ? ESTADOS.LIBERADO_TINT : ESTADOS.Z003;
      updates.Receptor_Z003_Tej = '';
    } else if (isApprovedByMe(p, 'Receptor_Z003') || isApprovedByMe(p, 'receptor_Z003')) {
      newEstado = ESTADOS.Z003;
      updates.Receptor_Z003 = '';
    } else if (isApprovedByMe(p, 'Aprobador_Z002') || isApprovedByMe(p, 'aprobador_Z002')) {
      newEstado = ESTADOS.Z002;
      updates.Aprobador_Z002 = '';
    } else if (isApprovedByMe(p, 'Aprobador_Z001') || isApprovedByMe(p, 'aprobador_Z001')) {
      newEstado = ESTADOS.Z001;
      updates.Aprobador_Z001 = '';
    } else if (isApprovedByMe(p, 'Aprobador_Z000') || isApprovedByMe(p, 'aprobador_Z000')) {
      newEstado = ESTADOS.Z000;
      updates.Aprobador_Z000 = '';
    } else {
      setLoading(false);
      return;
    }

    updates.EstadoFlujo = newEstado;
    const motivoStr = (motivo || '').toString().trim();
    const logText = motivoStr ? `Reversa por ${user.name}: ${motivoStr}` : `Reversa por ${user.name}`;
    const currentTimeline = selectedPedido.timeline && Array.isArray(selectedPedido.timeline) ? selectedPedido.timeline : [];
    updates.Timeline = [...currentTimeline, { fecha: new Date().toLocaleDateString(), hora: new Date().toLocaleTimeString(), user: user.name, accion: logText, comment: motivoStr }];

    const pedidosAnteriores = pedidos;
    const cod = selectedPedido.CodPedido || selectedPedido.codPedido;
    const updatedGroup = { ...selectedPedido, estadoFlujo: newEstado, EstadoFlujo: newEstado, timeline: updates.Timeline, Timeline: updates.Timeline, ...updates };
    setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? updatedGroup : p));
    setSelectedPedido(null);
    setLoading(false);
    setSyncing(true);
    alert('✅ Reversa aplicada (sincronizando en segundo plano...)');

    try {
      const results = await Promise.all(items.map((it) => api.rollbackPedido(it.id_unico, motivoStr, user.name)));
      const failed = results.find((r) => r && !r.success);
      if (failed) {
        setPedidos(pedidosAnteriores);
        alert('Error al sincronizar la reversa. Se revirtió el cambio.\n' + (failed.error || ''));
      }
    } catch (e) {
      console.error(e);
      setPedidos(pedidosAnteriores);
      alert('Error al sincronizar. Se revirtió el cambio.\n' + (e.message || ''));
    } finally {
      setSyncing(false);
    }
  };

  const executeRestoreToZ001 = async () => {
    if (!selectedPedido) return;
    const items = selectedPedido.items || [];
    if (items.length === 0) {
      alert('Pedido sin ítems');
      return;
    }
    if (estado(selectedPedido) !== ESTADOS.RECHAZADO) {
      alert('Solo se puede restaurar un pedido rechazado.');
      return;
    }
    setLoading(true);
    const nextStatus = ESTADOS.Z001;
    const updates = {
      EstadoFlujo: nextStatus,
      Aprobador_Z000: user.name
    };
    const logText = `Restaurado por ${user.name}: de RECHAZADO a Z001`;
    const currentTimeline = selectedPedido.timeline && Array.isArray(selectedPedido.timeline) ? selectedPedido.timeline : [];
    updates.Timeline = [...currentTimeline, { fecha: new Date().toLocaleDateString(), hora: new Date().toLocaleTimeString(), user: user.name, accion: logText, comment: '' }];

    const pedidosAnteriores = pedidos;
    const cod = selectedPedido.CodPedido || selectedPedido.codPedido;
    const updatedGroup = { ...selectedPedido, estadoFlujo: nextStatus, EstadoFlujo: nextStatus, timeline: updates.Timeline, Timeline: updates.Timeline, ...updates };
    setPedidos((prev) => prev.map((p) => (p.CodPedido === cod || p.codPedido === cod) ? updatedGroup : p));
    setSelectedPedido(null);
    setLoading(false);
    setSyncing(true);
    alert('✅ Pedido restaurado a Z001 (sincronizando...)');

    try {
      const results = await Promise.all(items.map((it) => api.restoreRejected(it.id_unico, user.name)));
      const failed = results.find((r) => r && !r.success);
      if (failed) {
        setPedidos(pedidosAnteriores);
        alert('Error al sincronizar. Se revirtió el cambio.\n' + (failed.error || ''));
      }
    } catch (e) {
      console.error(e);
      setPedidos(pedidosAnteriores);
      alert('Error al sincronizar. Se revirtió el cambio.');
    } finally {
      setSyncing(false);
    }
  };

  const buildTree = () => {
    const root = { name: "TOTAL PLANTA", value: 0, children: [] };
    const groups = {};
    pedidos.forEach((p) => {
      const key = p.TipoTela || p.tipoTela || 'Otros';
      if (!groups[key]) groups[key] = { name: key, value: 0, children: [], rows: [] };
      const m = Number(p.totalMetros ?? p.metros ?? 0);
      groups[key].value += m;
      groups[key].rows.push(p);
    });
    root.children = Object.values(groups).map((g) => {
      const subGroups = {};
      g.rows.forEach((p) => {
        const subKey = p.NombreCliente || p.cliente || 'Sin Cliente';
        const m = Number(p.totalMetros ?? p.metros ?? 0);
        if (!subGroups[subKey]) subGroups[subKey] = { name: subKey, value: 0 };
        subGroups[subKey].value += m;
      });
      g.children = Object.values(subGroups);
      return g;
    });
    root.value = pedidos.reduce((acc, p) => acc + Number(p.totalMetros ?? p.metros ?? 0), 0);
    return root;
  };

  if (!user) {
    return (
      <LoginScreen
        loginUser={loginUser}
        setLoginUser={setLoginUser}
        loginPass={loginPass}
        setLoginPass={setLoginPass}
        loginError={loginError}
        handleLogin={handleLogin}
      />
    );
  }

  const roleInfo = ROLES[USERS[user.username].role];
  const pendingCount = pedidos.filter((p) => canApprove(p)).length;

  const isPendiente = (p) => {
    const e = p.estadoFlujo || p.EstadoFlujo;
    return e === ESTADOS.Z000 || e === ESTADOS.Z001 || e === ESTADOS.Z002 || e === ESTADOS.Z003;
  };
  const isLiberado = (p) => {
    const e = p.estadoFlujo || p.EstadoFlujo;
    return e === ESTADOS.LIBERADO || e === ESTADOS.LIBERADO_TEJ || e === ESTADOS.LIBERADO_TINT;
  };
  const bandejaPendientes = pedidos.filter(isPendiente);
  const miBandejaCount = pedidos.filter((p) => isPendiente(p) && canApprove(p)).length;
  const kpiBandeja = {
    miBandeja: miBandejaCount,
    porAprobarM: bandejaPendientes.reduce((s, p) => s + (p.totalMetros ?? 0), 0),
    aprobadosM: pedidos.filter(isLiberado).reduce((s, p) => s + (p.totalMetros ?? 0), 0),
    valorPendiente: bandejaPendientes.reduce((s, p) => s + (p.totalValor ?? 0), 0),
    libHoy: pedidos.filter(isLiberado).length
  };

  const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'bandeja', label: 'Bandeja', icon: CheckSquare, badge: pendingCount },
  { id: 'plan', label: 'Plan', icon: Calendar },
  { id: 'cascade', label: 'Cascada', icon: GitFork },
  { id: 'agenda', label: 'Agenda', icon: MessageSquare }
];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 flex font-sans pb-safe">
      {/* Sidebar desktop */}
      <aside className="w-64 bg-slate-900 text-slate-300 flex-col hidden md:flex shadow-xl z-20 flex-shrink-0">
        <div className="p-6 border-b border-slate-800">
          <h2 className="text-xl font-bold text-white flex items-center gap-2"><Database className="text-blue-500" /> InsightFlow Z</h2>
          <div className="mt-4 flex items-center gap-3 bg-slate-800 p-3 rounded-lg">
            <div className={`w-8 h-8 rounded-full ${roleInfo.color} flex items-center justify-center text-white font-bold text-xs`}>{user.avatar}</div>
            <div className="overflow-hidden">
              <p className="text-sm font-bold text-white truncate">{user.name}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 truncate">{roleInfo.label}</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          {navItems.map(({ id, label, icon: Icon, badge }) => (
            <button key={id} onClick={() => setView(id)} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${view === id ? 'bg-blue-600 text-white' : 'hover:bg-slate-800'}`}>
              <Icon size={18} /> {label}
              {badge > 0 && <span className="ml-auto bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold">{badge}</span>}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <button onClick={() => setUser(null)} className="w-full flex items-center gap-2 text-slate-400 hover:text-white px-4 py-2"><LogOut size={16} /> Cerrar Sesión</button>
        </div>
      </aside>

      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-slate-900 text-slate-300 shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 flex justify-between items-center border-b border-slate-800">
              <h2 className="font-bold text-white flex items-center gap-2"><Database className="text-blue-500" /> InsightFlow Z</h2>
              <button onClick={() => setMobileMenuOpen(false)} className="p-2 text-slate-400 hover:text-white"><X size={24} /></button>
            </div>
            <div className="p-4 flex items-center gap-3 bg-slate-800 rounded-lg mx-4 mt-4">
              <div className={`w-10 h-10 rounded-full ${roleInfo.color} flex items-center justify-center text-white font-bold text-sm`}>{user.avatar}</div>
              <div>
                <p className="font-bold text-white">{user.name}</p>
                <p className="text-xs text-slate-400">{roleInfo.label}</p>
              </div>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map(({ id, label, icon: Icon, badge }) => (
                <button key={id} onClick={() => { setView(id); setMobileMenuOpen(false); }} className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-lg transition-colors text-left ${view === id ? 'bg-blue-600 text-white' : 'hover:bg-slate-800'}`}>
                  <Icon size={20} /> <span>{label}</span>
                  {badge > 0 && <span className="ml-auto bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">{badge}</span>}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button onClick={() => setUser(null)} className="w-full flex items-center gap-2 text-slate-400 hover:text-white px-4 py-3 text-left"><LogOut size={18} /> Cerrar Sesión</button>
            </div>
          </aside>
        </div>
      )}

      <main className="flex-1 overflow-y-auto min-h-screen relative bg-slate-50 pb-20 md:pb-0">
        <header className="bg-white border-b border-slate-200 p-3 md:p-4 sticky top-0 z-10 flex justify-between items-center shadow-sm gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={() => setMobileMenuOpen(true)} className="md:hidden p-2 -ml-2 rounded-lg hover:bg-slate-100 flex-shrink-0" aria-label="Menú">
              <Menu size={24} className="text-slate-700" />
            </button>
            <h1 className="text-base md:text-xl font-bold uppercase tracking-tight text-slate-800 truncate">{view}</h1>
          </div>
          <div className="flex items-center gap-2 md:gap-3 flex-shrink-0">
            {(refreshing || loading || syncing) ? (
              <span className="hidden sm:flex items-center gap-2 px-2 md:px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                {refreshing ? 'Cargando...' : syncing ? 'Sincronizando...' : 'Procesando...'}
              </span>
            ) : (
              <span className="hidden sm:flex items-center gap-2 px-2 md:px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Actualizado
              </span>
            )}
            <button onClick={loadData} disabled={refreshing} className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-full text-slate-500 hover:text-blue-600 transition-colors disabled:opacity-50" title="Refrescar" aria-label="Refrescar"><RefreshCw size={20} /></button>
          </div>
        </header>

        {view === 'bandeja' && (
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white py-3 px-3 md:px-4 shadow-lg overflow-x-auto">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 md:gap-3 text-center max-w-7xl mx-auto min-w-0">
              <div className="bg-white/10 rounded p-2 md:p-2.5 backdrop-blur min-w-[80px]">
                <p className="text-xl md:text-2xl font-bold">{kpiBandeja.miBandeja}</p>
                <p className="text-[10px] md:text-xs opacity-90">Mi Bandeja</p>
              </div>
              <div className="bg-white/10 rounded p-2 backdrop-blur">
                <p className="text-2xl font-bold">{kpiBandeja.porAprobarM.toLocaleString()} m</p>
                <p className="text-xs opacity-90">Por Aprobar</p>
              </div>
              <div className="bg-white/10 rounded p-2 backdrop-blur">
                <p className="text-2xl font-bold">{kpiBandeja.aprobadosM.toLocaleString()} m</p>
                <p className="text-xs opacity-90">Aprobados</p>
              </div>
              <div className="bg-white/10 rounded p-2 backdrop-blur">
                <p className="text-2xl font-bold">S/ {(kpiBandeja.valorPendiente / 1000).toFixed(0)}K</p>
                <p className="text-xs opacity-90">Valor Pendiente</p>
              </div>
              <div className="bg-white/10 rounded p-2 backdrop-blur">
                <p className="text-2xl font-bold">{kpiBandeja.libHoy}</p>
                <p className="text-xs opacity-90">Lib. Hoy</p>
              </div>
            </div>
          </div>
        )}

        <div className="p-3 md:p-6 max-w-7xl mx-auto">
          {view === 'dashboard' && <DashboardView user={user} roleInfo={roleInfo} pedidos={pedidos} />}
          {view === 'bandeja' && (
            <BandejaView
              pedidos={pedidos}
              selectedPedido={selectedPedido}
              setSelectedPedido={setSelectedPedido}
              user={user}
              canApprove={canApprove}
              canRollback={canRollback}
              canRestoreRejected={canRestoreRejected}
              executeAction={executeAction}
              executeRollback={executeRollback}
              executeRestoreToZ001={executeRestoreToZ001}
              updateSubEstado={updateSubEstado}
              updateComentariosPCP={updateComentariosPCP}
              updateEnlacesPCP={updateEnlacesPCP}
              updateDestinoArea={updateDestinoArea}
              executeSetStatus={executeSetStatus}
              approversByEstado={APPROVERS_BY_ESTADO}
              loading={loading}
              syncing={syncing}
              refreshing={refreshing}
            />
          )}
          {view === 'plan' && <PlanView planData={planData} />}
          {view === 'cascade' && <CascadeView buildTree={buildTree} />}
          {view === 'agenda' && <AgendaView />}
        </div>

        {/* Bottom nav móvil - acceso rápido a Bandeja para aprobar */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-30 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] safe-area-bottom">
          <div className="flex justify-around items-center py-2 px-1">
            {navItems.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                onClick={() => setView(id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 px-4 min-w-[64px] min-h-[56px] rounded-xl transition-colors touch-manipulation ${view === id ? 'bg-blue-50 text-blue-600' : 'text-slate-500 hover:bg-slate-50'}`}
              >
                <span className="relative">
                  <Icon size={22} strokeWidth={2} />
                  {badge > 0 && id === 'bandeja' && (
                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{badge}</span>
                  )}
                </span>
                <span className="text-[10px] font-medium">{label}</span>
              </button>
            ))}
          </div>
        </nav>
      </main>
    </div>
  );
}

export default App;
