import { useState } from "react";
import { Page, PageGrid } from "@/components/shared/Page";
import { SectionCard } from "@/components/shared/SectionCard";
import { ListRow } from "@/components/shared/ListRow";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { ThemeSwitch } from "@/components/shared/ThemeSwitch";
import { SettingsSheet, type SecaoDasConfiguracoes } from "@/components/settings/SettingsSheet";
import { useAuth } from "@/contexts/AuthContext";
import { formatBRL } from "@/lib/financial-utils";

/** Configurações da conta: cada linha abre a folha da sua parte. */
const SettingsPage = () => {
    const { user, profile, signOut } = useAuth();
    const [secao, setSecao] = useState<SecaoDasConfiguracoes | null>(null);

    const dados = profile ? [profile.business_name, profile.phone].filter(Boolean).join(", ") : "";
    const comissao = profile?.default_commission != null ? `comissão de ${String(profile.default_commission).replace(".", ",")}%` : "sem comissão padrão";

    return (
        <Page title="Configurações" subtitle="Ficam guardadas na sua conta e valem em qualquer aparelho.">
            <PageGrid>
                <SectionCard title="Minha loja">
                    {!profile ? (
                        <ListSkeleton />
                    ) : (
                        <>
                            <ListRow title="Meus dados" subtitle={dados || "Nome do negócio e telefone"} onClick={() => setSecao("dados")} />
                            <ListRow
                                title="Meta do mês e comissão"
                                subtitle={`${profile.monthly_goal ? `Meta de ${formatBRL(profile.monthly_goal)}` : "Sem meta"}, ${comissao}`}
                                onClick={() => setSecao("vendas")}
                            />
                            <ListRow
                                title="Texto da cobrança"
                                subtitle={profile.charge_message_template ? "Usando o seu texto" : "Usando o texto padrão"}
                                onClick={() => setSecao("cobranca")}
                            />
                        </>
                    )}
                </SectionCard>
                <SectionCard title="Minha conta">
                    <ListRow title="E-mail de entrada" subtitle={user?.email ?? ""} />
                    <ThemeSwitch id="modo-escuro-config" className="min-h-16 rounded-none px-4 text-base" />
                    <ListRow title="Sair" subtitle="Fecha a sua conta neste aparelho" onClick={() => signOut()} />
                </SectionCard>
            </PageGrid>

            {secao && profile && <SettingsSheet secao={secao} profile={profile} onClose={() => setSecao(null)} />}
        </Page>
    );
};

export default SettingsPage;
