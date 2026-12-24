import { useAuth } from "../auth";
import { LoadState } from "../components/LoadState";
import { ProfileForm } from "../components/profile/ProfileForm";

export function ProfilePage() {
  const { profile } = useAuth();
  return (
    <>
      <h1>Your profile</h1>
      <LoadState of={profile} label="Loading your profile">
        {(data) => <ProfileForm initial={data} />}
      </LoadState>
    </>
  );
}
