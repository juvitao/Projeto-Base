import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { traduzErro } from "@/lib/errors";
import { AuthForm } from "@/components/auth/AuthForm";

const Login = () => {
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

  const handleLogin = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast({ title: "Você entrou" });
      navigate("/");
    } catch (error) {
      toast({
        title: "Não foi possível entrar",
        description: traduzErro(error),
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthForm
      title="Entrar"
      text="Use o e-mail e a senha da sua conta."
      submitLabel="Entrar"
      mode="entrar"
      isLoading={isLoading}
      onSubmit={handleLogin}
      other={{ question: "Não tem conta?", label: "Criar conta", to: "/signup" }}
    />
  );
};

export default Login;
