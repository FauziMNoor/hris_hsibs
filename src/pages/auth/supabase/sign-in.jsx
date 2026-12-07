import SignInView from 'src/auth/view/supabase/sign-in-view';

// ----------------------------------------------------------------------

const metadata = { title: 'Masuk | HRIS - HSI Boarding School' };

export default function Page() {
  return (
    <>
      <title>{metadata.title}</title>

      <SignInView />
    </>
  );
}
