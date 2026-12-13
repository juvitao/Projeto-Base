import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { AuthForm } from "@/components/auth/AuthForm";

const SignUp = () => {
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        navigate("/");
      }
    });
  }, [navigate]);

  const handleSignUp = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/`
        }
      });
      if (error) throw error;

      toast({
        title: "Conta criada",
        description: "Abra o e-mail que enviamos e toque no link para confirmar. Se não chegar, olhe a caixa de spam."
      });
    } catch (error) {
      toast({
        title: "A conta não foi criada",
        description: traduzErro(error),
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthForm
      title="Criar conta"
      text="Só precisa de um e-mail e de uma senha."
      submitLabel="Criar conta"
      mode="criar"
      isLoading={isLoading}
      onSubmit={handleSignUp}
      other={{ question: "Já tem conta?", label: "Entrar", to: "/login" }}
    />
  );
};

export default SignUp;
