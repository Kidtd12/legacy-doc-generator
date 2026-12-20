import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl">Sign in to LegacyDoc</CardTitle>
        <CardDescription>
          Access your projects, AST analysis history, and generated documentation.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<div className="h-48 animate-pulse rounded-lg bg-surface-muted" />}>
          <LoginForm />
        </Suspense>
      </CardContent>
    </Card>
  );
}
