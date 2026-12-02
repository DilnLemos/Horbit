import { Component, type ReactNode } from 'react';

import { Button } from './Button';

interface State {
  error: Error | null;
}

/** Último recurso ante un fallo de render: mensaje claro y forma de recuperarse. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto mt-16 flex max-w-md flex-col items-start gap-4">
        <h1 className="text-xl font-semibold">Algo salió mal en esta pantalla</h1>
        <p className="text-ink-2">Tus datos están a salvo. Recarga la página para continuar.</p>
        <Button variant="primary" onClick={() => window.location.reload()}>
          Recargar
        </Button>
      </div>
    );
  }
}
