import { AppProviders } from '@/components/providers/app-providers';
import { AuthForm } from '@/components/auth/auth-form';

export default function RegisterPage() {
  return (
    <AppProviders>
      <AuthForm mode="register" />
    </AppProviders>
  );
}
