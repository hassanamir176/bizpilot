import { ChatView } from './components/ChatView'
import { DatasetInspector } from './components/DatasetInspector'
import { Header } from './components/Header'
import { InsightsView } from './components/InsightsView'
import { OperationsView } from './components/OperationsView'
import { PnLView } from './components/PnLView'
import { PosModal } from './components/PosModal'
import { SettingsView } from './components/SettingsView'
import { Sidebar } from './components/Sidebar'
import { SignInPage } from './components/SignInPage'
import { AuthProvider, useAuth } from './context/AuthContext'
import { CompanyConfigProvider } from './context/CompanyConfigContext'
import { DataProvider, useData } from './context/DataContext'
import { LocaleProvider } from './context/LocaleContext'
import { ThemeProvider } from './context/ThemeContext'

function Shell() {
  const { view } = useData()

  return (
    <div className="relative flex h-full min-h-screen bg-bp-bg text-bp-text">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-32 top-20 h-72 w-72 rounded-full bg-indigo-600/10 blur-[100px]" />
        <div className="absolute bottom-10 right-0 h-80 w-80 rounded-full bg-violet-600/10 blur-[110px]" />
      </div>
      <Sidebar />
      <div className="relative z-0 flex min-w-0 flex-1 flex-col overflow-visible">
        <Header />
        <main className="relative z-0 min-h-0 flex-1 overflow-hidden pt-10 lg:pt-0">
          {view === 'chat' ? (
            <ChatView />
          ) : view === 'insights' ? (
            <InsightsView />
          ) : view === 'operations' ? (
            <OperationsView />
          ) : view === 'pnl' ? (
            <PnLView />
          ) : (
            <SettingsView />
          )}
        </main>
      </div>
      <PosModal />
      <DatasetInspector />
    </div>
  )
}

function Gate() {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <SignInPage />
  return (
    <CompanyConfigProvider>
      <DataProvider>
        <Shell />
      </DataProvider>
    </CompanyConfigProvider>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <LocaleProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </LocaleProvider>
    </ThemeProvider>
  )
}
