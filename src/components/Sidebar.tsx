import { Calendar, LayoutDashboard, Users, Mic, Wallet, Menu, X, LogOut, History } from "lucide-react";

export type AppTab = "dashboard" | "agenda" | "pacientes" | "atendimento" | "financeiro" | "historico";

interface SidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  mobileOpen: boolean;
  onToggleMobile: (open: boolean) => void;
  userEmail?: string;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof Calendar }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "agenda", label: "Agenda", icon: Calendar },
  { id: "pacientes", label: "Pacientes", icon: Users },
  { id: "atendimento", label: "Atendimento & IA", icon: Mic },
  { id: "financeiro", label: "Financeiro", icon: Wallet },
  { id: "historico", label: "Histórico clínico", icon: History },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  mobileOpen,
  onToggleMobile,
  userEmail,
  onSignOut,
}: SidebarProps) {
  const handleSelect = (tab: AppTab) => {
    onSelectTab(tab);
    onToggleMobile(false);
  };

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#F2EFE9] px-4 py-6 border-r border-[#E5E0D8]">
      <div>
        <div className="px-3 pb-8">
          <div className="flex items-center gap-2.5">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-[#4E6E5D] shrink-0"
            >
              <path
                d="M12 21C12 21 5 16.5 5 10.5C5 6.5 8 3 12 3C16 3 19 6.5 19 10.5C19 16.5 12 21 12 21Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 21V9M12 13L15.5 10.5M12 15.5L8.5 13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-display text-[17px] font-medium tracking-tight text-[#2C302E] leading-snug">
              Cícera Alves da Silva
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#636965]">Consultório de Psicologia</p>
        </div>

        <nav aria-label="Navegação principal" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4E6E5D] whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-[#FFFFFF] text-[#2C302E] shadow-xs border border-[#E5E0D8]"
                    : "text-[#575E5A] hover:bg-[#EAE5DC] hover:text-[#2C302E]"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? "text-[#4E6E5D]" : "text-[#6D7470]"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="px-2 pt-4 border-t border-[#E5E0D8] space-y-2.5">
        {userEmail && (
          <p className="px-1 text-xs text-[#636965] truncate" title={userEmail}>
            {userEmail}
          </p>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#575E5A] hover:bg-[#EAE5DC] hover:text-[#2C302E] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0 text-[#6D7470]" aria-hidden="true" />
          <span>Sair</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Header */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-[#F2EFE9] border-b border-[#E5E0D8] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="text-[#4E6E5D] shrink-0"
          >
            <path
              d="M12 21C12 21 5 16.5 5 10.5C5 6.5 8 3 12 3C16 3 19 6.5 19 10.5C19 16.5 12 21 12 21Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12 21V9M12 13L15.5 10.5M12 15.5L8.5 13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display text-base font-medium text-[#2C302E] truncate">
            Cícera Alves da Silva
          </span>
        </div>
        <button
          type="button"
          onClick={() => onToggleMobile(!mobileOpen)}
          aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"}
          className="p-2 rounded-lg text-[#2C302E] hover:bg-[#EAE5DC] transition-colors shrink-0"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[#2C302E]/25"
            onClick={() => onToggleMobile(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] h-full">{navContent}</aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>
    </>
  );
}
