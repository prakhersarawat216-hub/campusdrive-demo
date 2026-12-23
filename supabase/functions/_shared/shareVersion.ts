interface ShareVersionLink {
  file_id: string;
  tenant_id: string;
}

interface ShareVersionFile {
  id: string;
  tenant_id: string;
}

interface ShareVersionRecord {
  file_id: string;
  tenant_id: string;
}

export function isShareVersionBound(
  link: ShareVersionLink,
  file: ShareVersionFile,
  version: ShareVersionRecord,
): boolean {
  return (
    link.file_id === file.id &&
    link.tenant_id === file.tenant_id &&
    version.file_id === file.id &&
    version.tenant_id === file.tenant_id
  );
}
