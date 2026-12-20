ObjC.import("Foundation");

function read(url, key) {
  const value = Ref();
  const ok = url.getResourceValueForKeyError(value, key, null);
  return ok && value[0] && !value[0].isNil() ? ObjC.unwrap(value[0]) : null;
}

function run(argv) {
  const [action, list] = argv;
  const files = JSON.parse(ObjC.unwrap($.NSString.stringWithContentsOfFileEncodingError(list, $.NSUTF8StringEncoding, null)));
  return JSON.stringify(
    files.map((file) => {
      const url = $.NSURL.fileURLWithPath(file);
      if (action === "release") return $.NSFileManager.defaultManager.evictUbiquitousItemAtURLError(url, null);
      return read(url, "NSURLIsUbiquitousItemKey") && read(url, "NSURLUbiquitousItemIsUploadedKey") ? true : false;
    }),
  );
}
