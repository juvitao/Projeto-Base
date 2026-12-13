import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";

/** Endereço que não existe: explica e leva de volta ao Início. */
const NotFound = () => (
  <div className="grid min-h-dvh place-items-center bg-background px-4">
    <div className="w-full max-w-sm rounded-2xl border border-border bg-card">
      <EmptyState
        icon={Compass}
        title="Essa página não existe"
        text="O endereço pode ter mudado ou foi digitado errado."
        action={
          <Button asChild>
            <Link to="/">Voltar para o Início</Link>
          </Button>
        }
      />
    </div>
  </div>
);

export default NotFound;
