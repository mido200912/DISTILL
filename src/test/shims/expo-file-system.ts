export class File {
  uri: string;
  exists = false;
  constructor(uri: string) {
    this.uri = uri;
  }
  delete() {}
}
