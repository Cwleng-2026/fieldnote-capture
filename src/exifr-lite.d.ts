declare module 'exifr/dist/lite.esm.mjs' {
	interface GpsResult {
		latitude: number;
		longitude: number;
	}
	export function gps(data: ArrayBuffer | Uint8Array | Blob | File): Promise<GpsResult | undefined>;
}
