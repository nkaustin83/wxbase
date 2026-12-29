// With two root layouts, Next can't tell whose page a missing address is. It stays your old one. Next asks for a whole page here, so this is
// your old layout with your old page in it. It needs experimental: { globalNotFound: true } in next.config.
import OldLayout from "./(old)/layout";
import NotFound from "./(old)/not-found";

// Leave out what your layout does not have.
export { metadata, viewport } from "./(old)/layout";

export default function Missing() {
  return (
    <OldLayout>
      <NotFound />
    </OldLayout>
  );
}
