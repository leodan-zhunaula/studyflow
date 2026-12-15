import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { ErrorState } from './Skeleton'

// =============================================================================
// ErrorBoundary — red de seguridad cuando un componente falla al dibujarse
// =============================================================================
// Sin esto, un error de React en cualquier pantalla deja TODA la página en blanco (hallazgo de la QA
// de persistencia: un fallo al renderizar dejaba un fondo negro sin explicación). React solo permite
// capturarlos con un componente de CLASE (`getDerivedStateFromError`); los hooks no sirven para esto.
// Muestra el mismo estado de error del resto de la app, con «Reintentar» (vuelve a dibujar) y
// «Recargar la página». Los datos ya guardados en el servidor no se pierden.
// -----------------------------------------------------------------------------

interface Props {
  children: ReactNode
}

export class ErrorBoundary extends Component<Props, { failed: boolean; message: string }> {
  state = { failed: false, message: '' }

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, message: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    // Queda en la consola del navegador para quien depure; no se envía a ningún sitio.
    console.error('StudyFlow: error al dibujar la pantalla', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg-app p-6">
        <div className="space-y-4 text-center">
          <ErrorState
            title="Algo salió mal al mostrar esta pantalla"
            message="Tus datos guardados no se perdieron. Puedes reintentar o recargar la página."
            onRetry={() => this.setState({ failed: false, message: '' })}
          />
          <button type="button" onClick={() => window.location.reload()} className="text-label-small text-text-secondary underline hover:text-accent-text">
            Recargar la página
          </button>
          {this.state.message && <p className="mx-auto max-w-md text-badge text-text-muted">Detalle técnico: {this.state.message}</p>}
        </div>
      </div>
    )
  }
}
