/**
 * Makes the announcement clips on the host computer, using Windows' own speech voices
 * (System.Speech). The clips are kept in the data folder and sent to every player's device
 * over the LAN, so players' devices need no Cantonese voice of their own.
 *
 * If the host isn't Windows, or has no Hong Kong Chinese voice installed, nothing is made
 * and players use the clips bundled with the game (client/public/voice).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLIP_NAMES, CLIP_TEXT } from '@lan-mahjong/shared';

export type VoiceStatus =
  | { engine: 'host'; voice: string }
  | { engine: 'bundled'; reason: string }
  | { engine: 'making' };

let status: VoiceStatus = { engine: 'making' };

export function voiceStatus(): VoiceStatus {
  return status;
}

/** The clip file for a name, if the host has made it. Names are checked against the list. */
export function hostClipPath(dir: string, name: string): string | null {
  if (!CLIP_NAMES.includes(name)) return null;
  const p = join(dir, `${name}.wav`);
  return existsSync(p) ? p : null;
}

/** Lines of "name<TAB>words" for the speech script to read (UTF-8). */
export function manifestText(): string {
  return CLIP_NAMES.map((n) => `${n}\t${CLIP_TEXT[n]}`).join('\n') + '\n';
}

/** A fingerprint of the words, so clips are made again when a word changes. */
export function manifestHash(): string {
  return createHash('sha256').update(manifestText()).digest('hex').slice(0, 16);
}

/**
 * The PowerShell script. It picks a Hong Kong Chinese voice (Cantonese), writes one WAV per
 * clip, and exits with code 3 if no such voice is installed. Kept to plain ASCII so it
 * can't garble on any Windows language setting.
 */
export function speechScript(manifest: string, outDir: string): string {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  return [
    'Add-Type -AssemblyName System.Speech',
    '$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    '$voices = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like "zh-HK*" })',
    'if ($voices.Count -eq 0) { $synth.Dispose(); exit 3 }',
    '$synth.SelectVoice($voices[0].VoiceInfo.Name)',
    '$synth.Rate = -1',
    `$outDir = ${q(outDir)}`,
    `$lines = Get-Content -LiteralPath ${q(manifest)} -Encoding UTF8`,
    'foreach ($line in $lines) {',
    '  if ($line -eq "") { continue }',
    '  $parts = $line.Split([char]9)',
    '  $synth.SetOutputToWaveFile((Join-Path $outDir ($parts[0] + ".wav")))',
    '  $synth.Speak($parts[1])',
    '  $synth.SetOutputToNull()',
    '}',
    '$synth.Dispose()',
    'Write-Output $voices[0].VoiceInfo.Name',
    'exit 0',
    '',
  ].join('\r\n');
}

type Runner = (scriptPath: string) => Promise<{ code: number; out: string }>;

function runPowerShell(scriptPath: string): Promise<{ code: number; out: string }> {
  const exe = join(process.env.WINDIR ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
      windowsHide: true,
    });
    let out = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString('utf8')));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, out: out.trim() }));
  });
}

/**
 * Make every clip in `dir` unless they are already made for these words. Sets `status`.
 * `run` can be replaced in tests.
 */
export async function prepareHostClips(dir: string, run: Runner = runPowerShell): Promise<VoiceStatus> {
  const hashFile = join(dir, 'words.hash');
  const hash = manifestHash();
  if (
    existsSync(hashFile) &&
    readFileSync(hashFile, 'utf8') === hash &&
    CLIP_NAMES.every((n) => existsSync(join(dir, `${n}.wav`)))
  ) {
    status = { engine: 'host', voice: readFileSync(join(dir, 'voice.txt'), 'utf8') };
    return status;
  }
  mkdirSync(dir, { recursive: true });
  const manifest = join(dir, 'words.txt');
  const script = join(dir, 'make-clips.ps1');
  writeFileSync(manifest, manifestText(), 'utf8');
  writeFileSync(script, speechScript(manifest, dir), 'utf8');
  const { code, out } = await run(script);
  if (code === 3) {
    status = { engine: 'bundled', reason: 'No Hong Kong Chinese voice is installed on this computer.' };
  } else if (code !== 0 || !CLIP_NAMES.every((n) => existsSync(join(dir, `${n}.wav`)))) {
    status = { engine: 'bundled', reason: `Making the clips failed (exit ${code}).` };
  } else {
    writeFileSync(join(dir, 'voice.txt'), out.split(/\r?\n/).pop() ?? 'Windows voice', 'utf8');
    writeFileSync(hashFile, hash, 'utf8');
    status = { engine: 'host', voice: out.split(/\r?\n/).pop() ?? 'Windows voice' };
  }
  return status;
}

/** Start making clips in the background on Windows. Elsewhere, players use the bundled clips. */
export function startHostClips(dir: string, platform = process.platform): void {
  if (platform !== 'win32') {
    status = { engine: 'bundled', reason: 'The host computer is not Windows.' };
    return;
  }
  void prepareHostClips(dir).catch((err: unknown) => {
    status = { engine: 'bundled', reason: `Making the clips failed: ${String(err)}` };
  });
}
