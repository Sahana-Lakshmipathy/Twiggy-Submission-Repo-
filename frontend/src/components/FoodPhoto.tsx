interface Props {
  src: string | undefined;
  /** Size and corners; the photo is cropped to fit. */
  className: string;
  eager?: boolean;
}

/** The dish or restaurant is always named beside its photo, so the photo is decorative to screen readers. */
export function FoodPhoto({ src, className, eager = false }: Props) {
  return (
    <span className={`block shrink-0 overflow-hidden bg-sunken ${className}`}>
      {src && (
        <img
          src={src}
          alt=""
          width="1200"
          height="900"
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-103"
        />
      )}
    </span>
  );
}
