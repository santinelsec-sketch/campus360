import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

const FILE_NAME = 'installation.json';

interface InstallationInfo {
  installationId: string;
}

class InstallationStore {
  private get filePath(): string {
    return path.join(app.getPath('userData'), FILE_NAME);
  }

  getId(): string {
    try {
      if (fs.existsSync(this.filePath)) {
        const value = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as InstallationInfo;
        if (typeof value.installationId === 'string' && value.installationId.length >= 8) {
          return value.installationId;
        }
      }
    } catch {
      // Regenerate a clean identifier when the local metadata is corrupt.
    }

    const installationId = crypto.randomUUID();
    fs.writeFileSync(this.filePath, JSON.stringify({ installationId }), { encoding: 'utf8', mode: 0o600 });
    return installationId;
  }
}

export const installationStore = new InstallationStore();
export default installationStore;