declare module "mapshaper" {
  type Input = Record<string, Buffer | string>;
  const mapshaper: {
    applyCommands(
      commands: string,
      input: Input,
    ): Promise<Record<string, Buffer | string>>;
  };
  export default mapshaper;
}
