import { Activity, AlertTriangle, ArrowDownLeft, ArrowUpLeft, Cable, CheckCircle2, ChevronLeft, CircleDot, Command, Gauge, Router, Wifi } from "lucide-react";

const metrics = [
  { label:"الأجهزة المتصلة", value:"1,284", detail:"+8.2% هذا الأسبوع", icon:Router, tone:"teal" },
  { label:"المواقع النشطة", value:"38", detail:"من أصل 42 موقعاً", icon:Wifi, tone:"blue" },
  { label:"متوسط التوافر", value:"99.94%", detail:"آخر 30 يوماً", icon:Activity, tone:"green" },
  { label:"تنبيهات تحتاج مراجعة", value:"06", detail:"2 حرجة · 4 متوسطة", icon:AlertTriangle, tone:"amber" }
];
const sites = [
  {name:"مركز صنعاء الرئيسي",location:"صنعاء · اليمن",devices:"142 / 145",status:"مستقر",latency:"12 ms",online:true},
  {name:"نقطة تعز الشمالية",location:"تعز · اليمن",devices:"86 / 88",status:"مستقر",latency:"24 ms",online:true},
  {name:"محطة إب المركزية",location:"إب · اليمن",devices:"51 / 54",status:"تنبيه",latency:"86 ms",online:false},
  {name:"بوابة الحديدة",location:"الحديدة · اليمن",devices:"73 / 73",status:"مستقر",latency:"19 ms",online:true}
];

function MetricCard({item}:{item:(typeof metrics)[number]}) {
  const Icon=item.icon;
  return <article className="metric-card"><div className="metric-top"><span className={`metric-icon ${item.tone}`}><Icon size={19}/></span><span className="metric-label">{item.label}</span></div><div className="metric-value">{item.value}</div><div className="metric-detail">{item.detail}</div></article>;
}

export default function DashboardPage() {
  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Command size={21}/></div><div><strong>momken</strong><span>NETWORK MANAGER</span></div></div>
      <div className="workspace"><span className="workspace-dot"/> مساحة العمل الرئيسية <ChevronLeft size={15}/></div>
      <div className="nav-caption">مساحة الشبكة</div>
      <nav className="nav-list" aria-label="التنقل الرئيسي">
        <a className="nav-item active" href="#"><Gauge size={18}/> نظرة عامة</a>
        <a className="nav-item" href="#"><Router size={18}/> الأجهزة</a>
        <a className="nav-item" href="#"><Cable size={18}/> المواقع والموصلات</a>
        <a className="nav-item" href="#"><Activity size={18}/> مراقبة الشبكة</a>
        <a className="nav-item" href="#"><AlertTriangle size={18}/> التنبيهات <span className="nav-count">6</span></a>
      </nav>
      <div className="nav-caption lower">الإدارة</div>
      <nav className="nav-list" aria-label="إدارة المنصة">
        <a className="nav-item" href="#"><CircleDot size={18}/> الاكتشاف والطوبولوجيا</a>
        <a className="nav-item" href="#"><Command size={18}/> الإعدادات</a>
      </nav>
      <div className="sidebar-footer"><span className="status-pulse"/> جميع الخدمات تعمل</div>
    </aside>
    <section className="main-panel">
      <header className="topbar"><div><span className="eyebrow">مساحة العمل / لوحة التحكم</span><h1>نظرة عامة</h1></div><div className="top-actions"><span className="live-pill"><span/> مباشر</span><div className="avatar">MN</div></div></header>
      <div className="content">
        <section className="welcome-row"><div><h2>مرحباً بك في مركز الشبكة</h2><p>إليك ملخص حالة البنية التحتية لشبكتك الآن.</p></div><div className="updated"><span className="status-pulse"/> آخر تحديث قبل لحظات</div></section>
        <section className="metrics-grid" aria-label="مؤشرات الشبكة">{metrics.map(item=><MetricCard key={item.label} item={item}/>)}</section>
        <section className="section-heading"><div><h2>حالة المواقع</h2><p>مراقبة الاتصال والأجهزة حسب الموقع</p></div><a href="#">عرض جميع المواقع <ChevronLeft size={15}/></a></section>
        <section className="sites-panel">
          <div className="table-head"><span>الموقع</span><span>الأجهزة المتصلة</span><span>الحالة</span><span>زمن الاستجابة</span><span/></div>
          {sites.map(site=><div className="site-row" key={site.name}><div className="site-name"><span className="site-icon"><Router size={17}/></span><div><strong>{site.name}</strong><small>{site.location}</small></div></div><span className="device-count">{site.devices}</span><span className={site.online?"site-status good":"site-status warning"}><i/>{site.status}</span><span className="latency">{site.latency}</span><ChevronLeft className="row-arrow" size={16}/></div>)}
        </section>
        <section className="bottom-grid">
          <article className="info-panel">
            <div className="panel-title"><div><h3>حركة الشبكة</h3><p>استهلاك النطاق الترددي · آخر 24 ساعة</p></div><span className="period">آخر 24 ساعة</span></div>
            <div className="chart-placeholder"><div className="chart-grid"><span>100 Mbps</span><span>75 Mbps</span><span>50 Mbps</span><span>25 Mbps</span></div><svg viewBox="0 0 620 150" role="img" aria-label="رسم توضيحي لحركة الشبكة"><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#2dd4bf" stopOpacity=".25"/><stop offset="100%" stopColor="#2dd4bf" stopOpacity="0"/></linearGradient></defs><path d="M0 112 C35 105 45 75 82 84 S130 112 165 76 S220 55 248 69 S300 101 334 60 S385 48 415 66 S460 89 495 47 S550 54 580 30 L620 42 L620 150 L0 150Z" fill="url(#area)"/><path d="M0 112 C35 105 45 75 82 84 S130 112 165 76 S220 55 248 69 S300 101 334 60 S385 48 415 66 S460 89 495 47 S550 54 580 30 L620 42" fill="none" stroke="#2dd4bf" strokeWidth="2.5" strokeLinecap="round"/></svg></div>
            <div className="chart-legend"><span><i className="download-dot"/> تنزيل</span><span><i className="upload-dot"/> رفع</span><strong><ArrowDownLeft size={15}/> 82.4 Mbps <ArrowUpLeft size={15}/> 24.8 Mbps</strong></div>
          </article>
          <article className="info-panel connector-panel">
            <div className="panel-title"><div><h3>موصلات المواقع</h3><p>حالة الاتصال الآمن</p></div><span className="connector-count">38 / 42</span></div>
            <div className="connector-stat"><div className="connector-ring"><strong>90%</strong><small>متصل</small></div><div className="connector-legend"><span><i className="online-dot"/> متصل <b>38</b></span><span><i className="offline-dot"/> غير متصل <b>4</b></span></div></div>
            <div className="connector-note"><CheckCircle2 size={16}/> الاتصالات الصادرة تعمل دون الحاجة إلى IP عام</div>
          </article>
        </section>
        <footer className="page-footer"><span>Momken Network Manager <b>·</b> إصدار التأسيس 0.1</span><span>بنية آمنة للشبكات الموزعة</span></footer>
      </div>
    </section>
  </main>;
}
