import { redirect } from "next/navigation";
import { AuthForm } from "@/platform/auth/AuthForm";
import { isSupabaseConfigured } from "@/shared/api/config";
import { createSupabaseServerClient } from "@/shared/api/supabase-server";
import { LoginError } from "./LoginError";

export const metadata = { title: "Log in · Table Games Arena" };

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (isSupabaseConfigured) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/lobby");
  }

  const { error } = await searchParams;

  return (
    <div className="stack">
      {error && <LoginError error={error} />}
      <AuthForm />
    </div>
  );
}
