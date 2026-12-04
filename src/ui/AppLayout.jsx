import Header from "./Header";
import SiteFooter from "./SiteFooter";

function AppLayout({ children, account }) {
  return (
    <div className="flex min-h-dvh flex-col bg-stone-50">
      <Header account={account} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-0">
        {children}
      </main>

      <SiteFooter year={new Date().getUTCFullYear()} />
    </div>
  );
}

export default AppLayout;
