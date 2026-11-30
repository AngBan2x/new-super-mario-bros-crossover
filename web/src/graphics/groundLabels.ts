/**
 * Eleccion de etiqueta para suelo y bloques duros segun los vecinos.
 * Port de SimpleGround.checkNearbyGround (AS3). Los bordes del nivel cuentan como suelo presente.
 */
export interface Neighbors {
  above: boolean; below: boolean; left: boolean; right: boolean;
  aboveLeft: boolean; aboveRight: boolean; belowLeft: boolean; belowRight: boolean;
}
const Mid = 'Mid', Top = 'Top', Bot = 'Bot', Lft = 'Lft', Rht = 'Rht', Sin = 'Sin', Cor = 'Cor', Dual = 'Dual';

export function groundLabel(base: string, n: Neighbors): string {
  const { above, below, left, right, aboveLeft: al, aboveRight: ar, belowLeft: bl, belowRight: br } = n;
  let l = base;
  if (above) {
    if (below) {
      l += Mid;
      if (left) {
        if (right) {
          l += Mid;
          if (!al && !ar && !bl && !br) l += Cor;
          else if (!al && !ar && bl && br) l += Cor + Dual + Top;
          else if (!al && ar && !bl && br) l += Cor + Dual + Lft;
          else if (al && !ar && bl && !br) l += Cor + Dual + Rht;
          else if (al && ar && !bl && !br) l += Cor + Dual + Bot;
          else if (!al && ar && bl && br) l += Cor + Top + Lft;
          else if (al && !ar && bl && br) l += Cor + Top + Rht;
          else if (al && ar && !bl && br) l += Cor + Bot + Lft;
          else if (al && ar && bl && !br) l += Cor + Bot + Rht;
        } else {
          l += Rht;
          if (!al && !bl) l += Cor + Dual; else if (!al && bl) l += Cor + Top; else if (al && !bl) l += Cor + Bot;
        }
      } else if (right) {
        l += Lft;
        if (!ar && !br) l += Cor + Dual; else if (!ar && br) l += Cor + Top; else if (ar && !br) l += Cor + Bot;
      } else l += Sin;
    } else {
      l += Bot;
      if (left) {
        if (right) {
          l += Mid;
          if (!al && !ar) l += Cor + Dual; else if (al && !ar) l += Cor + Rht; else if (!al && ar) l += Cor + Lft;
        } else { l += Rht; if (!al) l += Cor; }
      } else if (right) { l += Lft; if (!ar) l += Cor; } else l += Sin;
    }
  } else if (below) {
    l += Top;
    if (left) {
      if (right) {
        l += Mid;
        if (!bl && !br) l += Cor + Dual; else if (bl && !br) l += Cor + Rht; else if (!bl && br) l += Cor + Lft;
      } else { l += Rht; if (!bl) l += Cor; }
    } else if (right) { l += Lft; if (!br) l += Cor; } else l += Sin;
  } else {
    l += Sin;
    if (left) l += right ? Mid : Rht; else if (right) l += Lft; else l += Sin;
  }
  return l;
}
