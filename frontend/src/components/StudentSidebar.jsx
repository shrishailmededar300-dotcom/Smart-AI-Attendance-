export default function StudentSidebar({ activeTab, setActiveTab }) {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '🏠' },
    { id: 'timetable', label: 'Timetable Matrix', icon: '🗓️' },
    { id: 'reports', label: 'Download Reports', icon: '📄' },
    { id: 'leave', label: 'Apply Leave', icon: '✉️' },
  ];

  return (
    <aside className="w-full md:w-64 bg-slate-900 text-white rounded-3xl p-4 shadow-xl border border-slate-800 shrink-0 space-y-6">
      <div className="px-3 pt-2">
        <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-3 py-1 rounded-full">
          Student Portal
        </span>
        <h2 className="text-xl font-black mt-2 text-white tracking-tight">Navigation</h2>
      </div>

      <nav className="space-y-1">
        {menuItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-xs font-extrabold transition-all text-left ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 scale-[1.02]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <span className="text-base">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 bg-slate-800/40 border border-slate-800 rounded-2xl text-center space-y-1 text-xs">
        <p className="font-bold text-slate-300">Need Assistance?</p>
        <p className="text-[11px] text-slate-500">Contact College Administration for credential support.</p>
      </div>
    </aside>
  );
}
