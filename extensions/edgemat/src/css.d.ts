// A style sheet imported as text (esbuild's text loader), to go into a page's <style>.
declare module "*.css" {
  const text: string;
  export default text;
}
