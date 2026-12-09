/** Icône du module FIEF : l'écusson « Graines d'éducatrices » (public/fief/crest.png). */
export function FiefBrandIcon({ size = 18, className }: { size?: number; className?: string; strokeWidth?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/fief/crest.png" alt="" width={size} height={size} draggable={false} className={`shrink-0 object-contain ${className ?? ""}`} style={{ width: size, height: size }} />
  );
}
