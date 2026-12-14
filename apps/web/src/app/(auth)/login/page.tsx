import { AppProviders } from '@/components/providers/app-providers';
import { AuthForm } from '@/components/auth/auth-form';

export default function LoginPage() {
  return (
    <AppProviders>
      <AuthForm mode="login" />
    </AppProviders>
  );
}
