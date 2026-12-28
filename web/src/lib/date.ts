import { timestampFromDate } from "@bufbuild/protobuf/wkt";

export const utc = (d: Date) =>
  timestampFromDate(
    new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())),
  );
