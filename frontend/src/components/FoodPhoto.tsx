/** A 4:3 food photo. The dish or restaurant is always named beside it, so it is decorative to screen readers. */
export function FoodPhoto({ src, eager = false }: { src: string | undefined; eager?: boolean }) {
  return (
    <span className="photo">
      {src && <img src={src} alt="" width="640" height="480" loading={eager ? "eager" : "lazy"} decoding="async" />}
    </span>
  );
}
