import {mountBinaryStudio} from './binary-studio.mjs';

export function mount(host) {
  return mountBinaryStudio(host, {
    name:'GeoLibre', extension:'.geolibre',
    saveExtensions:['.geolibre.json','.geolibre'],
    openExtensions:['.geolibre.json','.geolibre','.geojson'], imports:['.geojson'],
    openImportsAsNew:true, scopedStorage:true,
  });
}
