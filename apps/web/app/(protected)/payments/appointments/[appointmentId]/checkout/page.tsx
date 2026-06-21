import CheckoutPageClient from './CheckoutPageClient';

type CheckoutPageProps = {
  params: Promise<{
    appointmentId: string;
  }>;
};

export default async function CheckoutPage({ params }: CheckoutPageProps) {
  const { appointmentId } = await params;

  return <CheckoutPageClient appointmentId={appointmentId} />;
}