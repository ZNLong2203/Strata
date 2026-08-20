import type { ElementType } from "react";
import { renderMath } from "@/lib/math";

/**
 * Any string a model wrote, shown with its mathematics typeset.
 *
 * A server component, so KaTeX runs during the render and never reaches the browser. It
 * exists because the first attempt wired rendering into probes only and left it out of
 * repair lessons, the fracture headline and the classroom view — so `$\frac{1}{n}$` appeared
 * as source on the one screen a student reads most slowly. One component applied everywhere
 * is harder to half-finish.
 *
 * `renderMath` escapes everything outside the delimiters, so this is safe on untrusted text.
 */
export function Typeset({
  text,
  as: Tag = "span",
  className,
}: {
  text: string;
  as?: ElementType;
  className?: string;
}) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: renderMath(text) }} />;
}
