export function mountApp(root: HTMLElement): void {
  root.innerHTML = "";
  const title = document.createElement("h1");
  title.textContent = "Atlas Monde";
  root.append(title);
}
