/**
 * Browser page translation (and some extensions) swap or wrap the text nodes React owns. React then calls `removeChild` or
 * `insertBefore` on a node that is no longer where it left it and throws, which blanks the whole screen. These two
 * wrappers skip the mismatched call instead of throwing. Known React issue: facebook/react#11538.
 */
export function installDomMutationGuard(): void {
  if (typeof Node !== "function" || !Node.prototype) return;
  const proto = Node.prototype as Node & { __pulseGuarded?: boolean };
  if (proto.__pulseGuarded) return;
  proto.__pulseGuarded = true;

  const removeChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child;
    return removeChild.call(this, child) as T;
  };

  const insertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, reference: Node | null): T {
    if (reference && reference.parentNode !== this) return node;
    return insertBefore.call(this, node, reference) as T;
  };
}
