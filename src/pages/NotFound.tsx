import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EntryCard } from "@/components/auth/EntryCard";

/** Endereço que não existe: explica e leva de volta ao Início. */
const NotFound = () => (
  <EntryCard title="Essa página não existe" text="O endereço pode ter mudado ou foi digitado errado.">
    <Button asChild className="w-full">
      <Link to="/">Voltar para o Início</Link>
    </Button>
  </EntryCard>
);

export default NotFound;
