import { notFound } from "next/navigation";
import AccessNotice from "@/components/AccessNotice";
import RecruiterOfferForm from "@/components/RecruiterOfferForm";
import { serverSession } from "@/lib/serverSession";

export default async function RecruiterOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const applicationId = Number(id);
  if (!Number.isSafeInteger(applicationId) || applicationId < 1) {
    notFound();
  }

  const session = await serverSession();
  if (session?.user.role === "RECRUITER") {
    return <RecruiterOfferForm token={session.token} applicationId={applicationId} />;
  }
  return session ? (
    <AccessNotice title="Recruiters only" user={session.user}>
      Only a recruiter makes an offer.
    </AccessNotice>
  ) : (
    <AccessNotice title="Recruiters only" logInTo={`/recruiter/applications/${applicationId}/offer`}>
      Log in as a recruiter to make an offer.
    </AccessNotice>
  );
}
