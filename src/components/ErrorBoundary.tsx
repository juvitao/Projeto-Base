import { Component, ReactNode } from "react";

interface Props {
    children: ReactNode;
}

interface State {
    hasError: boolean;
    error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        // Log detalhado apenas no console (não expõe pro usuário)
        console.error("[ErrorBoundary] Erro capturado:", error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            const isDev = import.meta.env.DEV;

            return (
                <div className="grid min-h-dvh place-items-center bg-background px-4 text-center text-foreground">
                    <div className="w-full max-w-sm space-y-3 rounded-2xl border border-border bg-card px-6 py-8">
                        <h2 className="text-section">Algo deu errado</h2>
                        <p className="text-sm text-muted-foreground">
                            Recarregue a página. Se continuar, avise o suporte.
                        </p>
                        <button
                            type="button"
                            onClick={() => window.location.reload()}
                            className="h-12 rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-[0.97]"
                        >
                            Recarregar
                        </button>
                        {isDev && this.state.error && (
                            <pre className="max-w-full overflow-auto rounded-lg bg-destructive-soft p-3 text-left text-caption text-destructive-text">
                                {this.state.error.message}
                                {"\n"}
                                {this.state.error.stack}
                            </pre>
                        )}
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

