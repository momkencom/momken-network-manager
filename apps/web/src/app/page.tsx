"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Cable, Check, ChevronLeft, CircleAlert, Command, LogOut, Plus, Router, ShieldCheck, Wifi } from "lucide-react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

type Tenant = { id: string; name: string; slug: string };
type User = { id: string; email: string; role: "admin" | "operator" | "viewer" };
type Site = { id: string; name: string; slug: string; location: string | null; status: string; createdAt: string };
type Connector = { id: string; siteId: string; name: string; kind: "linux_go" | "mikrotik_routeros"; status: string; agentVersion: string | null; lastHeartbeatAt: string | null; enrolledAt: string | null; createdAt: string };
type AuthResult = { accessToken: string; user: User; tenant: Tenant; expiresIn: number };
type BootstrapResult = { connector: { id: string; name: string; status: string }; bootstrapToken: string; expiresInSeconds: number };

async function api<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers
    },
    cache: "no-store"
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(body?.message) ? body.message.join("، ") : body?.message;
    throw new Error(message || `تعذر تنفيذ الطلب (${response.status})`);
  }
  return body as T;
}

const statusLabel: Record<string, string> = {
  active: "نشط", pending_enrollment: "بانتظار التسجيل",
  awaiting_certificate: "بانتظار الشهادة", revoked: "ملغى",
  suspended: "موقوف"
};

export default function DashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authBusy, setAuthBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sites, setSites] = useState<Site[]>([]);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [siteName, setSiteName] = useState("");
  const [siteSlug, setSiteSlug] = useState("");
  const [siteLocation, setSiteLocation] = useState("");
  const [connectorName, setConnectorName] = useState("");
  const [connectorSiteId, setConnectorSiteId] = useState("");
  const [connectorKind, setConnectorKind] = useState<"linux_go" | "mikrotik_routeros">("linux_go");
  const [bootstrap, setBootstrap] = useState<BootstrapResult | null>(null);
  const [busy, setBusy] = useState(false);

  const loadWorkspace = useCallback(async (accessToken: string) => {
    setLoading(true);
    setError("");
    try {
      const [siteData, connectorData] = await Promise.all([
        api<Site[]>("/sites", accessToken),
        api<Connector[]>("/edge/connectors", accessToken)
      ]);
      setSites(siteData);
      setConnectors(connectorData);
      setConnectorSiteId(current => current || siteData[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تحميل بيانات الشبكة");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (token) void loadWorkspace(token); }, [token, loadWorkspace]);

  const activeConnectors = useMemo(() => connectors.filter(item => item.status === "active").length, [connectors]);
  const pendingConnectors = connectors.length - activeConnectors;

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const result = await api<AuthResult>(authMode === "login" ? "/auth/login" : "/auth/register", undefined, {
        method: "POST", body: JSON.stringify(payload)
      });
      setToken(result.accessToken);
      setTenant(result.tenant);
      setUser(result.user);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "تعذر تسجيل الدخول");
    } finally {
      setAuthBusy(false);
    }
  }

  async function createSite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true); setError("");
    try {
      await api<Site>("/sites", token, { method: "POST", body: JSON.stringify({ name: siteName, slug: siteSlug, location: siteLocation || undefined }) });
      setSiteName(""); setSiteSlug(""); setSiteLocation("");
      await loadWorkspace(token);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إنشاء الموقع"); }
    finally { setBusy(false); }
  }

  async function createConnector(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true); setError(""); setBootstrap(null);
    try {
      const result = await api<BootstrapResult>("/sites/connectors", token, {
        method: "POST", body: JSON.stringify({ name: connectorName, siteId: connectorSiteId, kind: connectorKind })
      });
      setBootstrap(result);
      setConnectorName("");
      await loadWorkspace(token);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "تعذر إنشاء الموصل"); }
    finally { setBusy(false); }
  }

  if (!token || !tenant || !user) {
    return <main className="auth-screen">
      <section className="auth-card">
        <div className="brand auth-brand"><div className="brand-mark"><Command size={21}/></div><div><strong>momken</strong><span>NETWORK MANAGER</span></div></div>
        <span className="auth-eyebrow">منصة إدارة شبكات مزودي الإنترنت</span>
        <h1>{authMode === "login" ? "مرحباً بعودتك" : "أنشئ مساحة شبكتك"}</h1>
        <p className="auth-subtitle">{authMode === "login" ? "سجّل الدخول لمتابعة المواقع والموصلات." : "ابدأ مساحة عمل مستقلة وآمنة لمؤسستك."}</p>
        <form onSubmit={authenticate} className="form-stack">
          {authMode === "register" && <label>اسم المؤسسة<input name="organizationName" required minLength={2} maxLength={120} placeholder="مثال: شبكة صنعاء" /></label>}
          <label>معرّف المؤسسة<input name="tenantSlug" required pattern="[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])" placeholder="sanaa-network" /></label>
          <label>البريد الإلكتروني<input name="email" type="email" required placeholder="admin@example.com" /></label>
          <label>كلمة المرور<input name="password" type="password" required minLength={authMode === "register" ? 12 : 1} maxLength={128} placeholder={authMode === "register" ? "12 حرفاً على الأقل" : "كلمة المرور"} /></label>
          {error && <div className="error-banner"><CircleAlert size={16}/>{error}</div>}
          <button className="primary-button" disabled={authBusy}>{authBusy ? "جارٍ التحقق..." : authMode === "login" ? "تسجيل الدخول" : "إنشاء المؤسسة"}</button>
        </form>
        <button className="text-button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setError(""); }}>
          {authMode === "login" ? "ليس لديك مساحة عمل؟ أنشئ مؤسسة جديدة" : "لديك حساب بالفعل؟ تسجيل الدخول"}
        </button>
        <div className="security-note"><ShieldCheck size={15}/> يتم الاحتفاظ برمز الدخول في ذاكرة الصفحة فقط، ولن يُحفظ في تخزين المتصفح.</div>
      </section>
    </main>;
  }

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Command size={21}/></div><div><strong>momken</strong><span>NETWORK MANAGER</span></div></div>
      <div className="workspace"><span className="workspace-dot"/><span>{tenant.name}</span><ChevronLeft size={15}/></div>
      <div className="nav-caption">إدارة الشبكة</div>
      <nav className="nav-list" aria-label="التنقل الرئيسي">
        <a className="nav-item active" href="#overview"><Activity size={18}/> نظرة عامة</a>
        <a className="nav-item" href="#sites"><Wifi size={18}/> المواقع</a>
        <a className="nav-item" href="#connectors"><Cable size={18}/> الموصلات</a>
      </nav>
      <div className="sidebar-footer"><span className="status-pulse"/> جلسة آمنة · {user.role === "admin" ? "مدير" : user.role === "operator" ? "مشغّل" : "مشاهد"}</div>
    </aside>
    <section className="main-panel">
      <header className="topbar"><div><span className="eyebrow">{tenant.slug} / مساحة العمل</span><h1>مركز الشبكة</h1></div><div className="top-actions"><span className="user-email">{user.email}</span><button className="icon-button" aria-label="تسجيل الخروج" onClick={() => { setToken(null); setTenant(null); setUser(null); setSites([]); setConnectors([]); }}><LogOut size={17}/></button></div></header>
      <div className="content" id="overview">
        <section className="welcome-row"><div><h2>نظرة عامة على الشبكة</h2><p>بيانات فعلية من مساحة العمل، وليست مؤشرات تجريبية.</p></div><button className="secondary-button" onClick={() => void loadWorkspace(token)} disabled={loading}>{loading ? "جارٍ التحديث..." : "تحديث البيانات"}</button></section>
        {error && <div className="error-banner page-error"><CircleAlert size={16}/>{error}</div>}
        <section className="metrics-grid">
          <article className="metric-card"><div className="metric-top"><span className="metric-icon teal"><Wifi size={19}/></span><span className="metric-label">المواقع المسجلة</span></div><div className="metric-value">{sites.length}</div><div className="metric-detail">ضمن المؤسسة الحالية</div></article>
          <article className="metric-card"><div className="metric-top"><span className="metric-icon blue"><Router size={19}/></span><span className="metric-label">إجمالي الموصلات</span></div><div className="metric-value">{connectors.length}</div><div className="metric-detail">موصلات Linux و MikroTik</div></article>
          <article className="metric-card"><div className="metric-top"><span className="metric-icon green"><Check size={19}/></span><span className="metric-label">موصلات نشطة</span></div><div className="metric-value">{activeConnectors}</div><div className="metric-detail">حاصلة على حالة active في قاعدة البيانات</div></article>
          <article className="metric-card"><div className="metric-top"><span className="metric-icon amber"><Cable size={19}/></span><span className="metric-label">تحتاج إكمال التسجيل</span></div><div className="metric-value">{pendingConnectors}</div><div className="metric-detail">بانتظار التسجيل أو الشهادة أو المراجعة</div></article>
        </section>
        <section className="section-heading" id="sites"><div><h2>المواقع</h2><p>إدارة مواقع الشبكة ضمن المؤسسة الحالية</p></div></section>
        <section className="management-grid">
          <article className="info-panel">
            <div className="panel-title"><div><h3>إضافة موقع جديد</h3><p>أنشئ موقعاً لربط أجهزة الشبكة به</p></div><Plus size={18}/></div>
            {user.role !== "viewer" ? <form className="form-stack compact" onSubmit={createSite}>
              <label>اسم الموقع<input value={siteName} onChange={e=>setSiteName(e.target.value)} required minLength={2} maxLength={120} placeholder="المركز الرئيسي" /></label>
              <label>المعرّف المختصر<input value={siteSlug} onChange={e=>setSiteSlug(e.target.value)} required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="main-office" dir="ltr" /></label>
              <label>الموقع الجغرافي <span className="optional-label">اختياري</span><input value={siteLocation} onChange={e=>setSiteLocation(e.target.value)} maxLength={240} placeholder="صنعاء، اليمن" /></label>
              <button className="primary-button" disabled={busy}>حفظ الموقع</button>
            </form> : <div className="empty-state">حسابك بصلاحية مشاهدة فقط ولا يمكنه إنشاء المواقع.</div>}
          </article>
          <article className="info-panel list-panel">
            <div className="panel-title"><div><h3>المواقع المسجلة</h3><p>{sites.length} موقع</p></div></div>
            {loading && sites.length === 0 ? <div className="empty-state">جارٍ تحميل المواقع...</div> : sites.length === 0 ? <div className="empty-state">لم تتم إضافة مواقع بعد. أنشئ أول موقع للبدء.</div> : sites.map(site=><div className="inventory-row" key={site.id}><span className="site-icon"><Wifi size={17}/></span><div className="inventory-main"><strong>{site.name}</strong><small>{site.slug}{site.location ? ` · ${site.location}` : ""}</small></div><span className="status-chip good">{statusLabel[site.status] ?? site.status}</span></div>)}
          </article>
        </section>
        <section className="section-heading" id="connectors"><div><h2>الموصلات الطرفية</h2><p>تسجيل وإدارة اتصالات المواقع الصادرة</p></div></section>
        <section className="management-grid">
          <article className="info-panel">
            <div className="panel-title"><div><h3>تسجيل موصل جديد</h3><p>أنشئ رمز تسجيل لمرة واحدة</p></div><Plus size={18}/></div>
            {user.role === "admin" ? <form className="form-stack compact" onSubmit={createConnector}>
              <label>اسم الموصل<input value={connectorName} onChange={e=>setConnectorName(e.target.value)} required minLength={2} maxLength={120} placeholder="بوابة الموقع الرئيسي" /></label>
              <label>الموقع المرتبط<select value={connectorSiteId} onChange={e=>setConnectorSiteId(e.target.value)} required><option value="">اختر الموقع</option>{sites.map(site=><option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
              <label>نوع الموصل<select value={connectorKind} onChange={e=>setConnectorKind(e.target.value as typeof connectorKind)}><option value="linux_go">Linux / Go Connector</option><option value="mikrotik_routeros">MikroTik RouterOS Agent</option></select></label>
              <button className="primary-button" disabled={busy || sites.length === 0}>إنشاء رمز التسجيل</button>
            </form> : <div className="empty-state">يتطلب إنشاء الموصل صلاحية مدير المؤسسة.</div>}
            {bootstrap && <div className="token-panel"><strong>رمز تسجيل لمرة واحدة</strong><p>انسخه الآن. لن يظهر مرة أخرى بعد مغادرة هذه الشاشة.</p><code dir="ltr">{bootstrap.bootstrapToken}</code><button className="secondary-button" onClick={() => { void navigator.clipboard.writeText(bootstrap.bootstrapToken); }}>نسخ الرمز</button><small>الصلاحية: {Math.floor(bootstrap.expiresInSeconds / 60)} دقيقة · الموصل: {bootstrap.connector.name}</small><button className="text-button" onClick={()=>setBootstrap(null)}>إخفاء الرمز</button></div>}
          </article>
          <article className="info-panel list-panel">
            <div className="panel-title"><div><h3>قائمة الموصلات</h3><p>{connectors.length} موصل</p></div></div>
            {loading && connectors.length === 0 ? <div className="empty-state">جارٍ تحميل الموصلات...</div> : connectors.length === 0 ? <div className="empty-state">لا توجد موصلات. أنشئ موصلاً لبدء الربط.</div> : connectors.map(connector=><div className="inventory-row" key={connector.id}><span className="site-icon"><Router size={17}/></span><div className="inventory-main"><strong>{connector.name}</strong><small>{connector.kind === "linux_go" ? "Linux / Go" : "MikroTik RouterOS"} · {sites.find(site=>site.id===connector.siteId)?.name ?? "موقع غير معروف"}</small></div><span className={connector.status === "active" ? "status-chip good" : "status-chip pending"}>{statusLabel[connector.status] ?? connector.status}</span></div>)}
          </article>
        </section>
        <footer className="page-footer"><span>Momken Network Manager · إصدار 0.1</span><span>الرموز السرية لا تُعرض إلا عند إنشائها</span></footer>
      </div>
    </section>
  </main>;
}
