import { createContext, useContext, useState } from "react";

const SidebarContext = createContext(undefined);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

export const Sidebar = ({ children, open: openProp, setOpen: setOpenProp }) => {
  const [openState, setOpenState] = useState(false);
  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <SidebarContext.Provider value={{ open, setOpen }}>
      {children}
    </SidebarContext.Provider>
  );
};

export const SidebarBody = ({ className, children, ...props }) => {
  const { open, setOpen } = useSidebar();
  return (
    <>
      {/* Desktop: sidebar fija */}
      <aside
        className={`hidden md:flex md:flex-col w-[260px] flex-shrink-0 bg-slate-900 px-4 py-4 ${className || ""}`}
        {...props}
      >
        {children}
      </aside>
      {/* Mobile: overlay fijo (no ocupa espacio en el layout) */}
      {open && (
        <div
          className="fixed inset-0 z-[100] md:hidden bg-slate-900 flex flex-col"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex justify-end p-4">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-2 text-slate-200 hover:bg-slate-800 rounded"
              aria-label="Cerrar menú"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 pb-8">
            {children}
          </div>
        </div>
      )}
    </>
  );
};
