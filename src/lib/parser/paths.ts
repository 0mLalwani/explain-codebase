import { isAbsolute, relative, sep } from "node:path";

/* Paths in the output are repository-relative and POSIX, so a Windows run and
   a Linux run produce the same data file. */
export function toRepositoryPath(root: string, absolutePath: string): string {
  //   ARG 1 = root = /home/user/app
  //   ARG 2 =absolutePath = /home/user/app/src/lib/utils.ts
  //   RETURNS => "src/lib/utils.ts"
  const relativePath = relative(root, absolutePath);
  return sep === "/" ? relativePath : relativePath.split(sep).join("/");
}

export function isInside(root: string, absolutePath: string): boolean {
  const relativePath = relative(root, absolutePath);
  return (
    relativePath !== "" &&
    !relativePath.startsWith("..") &&
    !isAbsolute(relativePath)
  );
}

export function isInsideNodeModules(root: string, absolutePath: string): boolean {
  const relativePath = toRepositoryPath(root, absolutePath);
  return relativePath.split("/").includes("node_modules");
}

// console.log(isInside("C:\\Users\\Downloads\\test", "D:\\Users\\Downloads\\test\\src\\lib\\utils.ts")); // => false
// => ".."
