// /components/message-parts/tool-nearby.tsx
import React from 'react';
import { NearbySearchSkeleton } from '@/components/tool-invocation-list-view';
import { NearbySearchMapView } from '@/components/message-parts/dynamic-imports';

export function renderNearbyPlacesTool(
  part: any,
  messageIndex: number,
  partIndex: number,
): React.ReactNode {
  switch (part.state) {
  case 'input-streaming':
  case 'input-available':
    return (
      <NearbySearchSkeleton type={part.input?.type || 'places'} key={`${messageIndex}-${partIndex}-tool`} />
    );
  case 'output-available':
    // Handle error cases or missing data
    if (!part.output.success || !part.output.center) {
      return (
        <div
          key={`${messageIndex}-${partIndex}-tool`}
          className="p-4 border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800 rounded-lg"
        >
          <p className="text-red-700 dark:text-red-300">
            {part.output.error ||
              'Unable to find nearby places. Please try a different location or search term.'}
          </p>
        </div>
      );
    }

    return (
      <NearbySearchMapView
        key={`${messageIndex}-${partIndex}-tool`}
        center={{
          lat: part.output.center?.lat || 0,
          lng: part.output.center?.lng || 0,
        }}
        places={
          part.output.places?.map((place: any) => ({
            name: place.name,
            location: place.location,
            place_id: place.place_id,
            vicinity: place.formatted_address,
            rating: place.rating,
            reviews_count: place.reviews_count,
            reviews: place.reviews,
            price_level: place.price_level,
            photos: place.photos,
            is_closed: !place.is_open,
            type: place.types?.[0]?.replace(/_/g, ' '),
            source: place.source,
            phone: place.phone,
            website: place.website,
            hours: place.opening_hours,
            distance: place.distance,
          })) || []
        }
        type={part.output.type || ''}
        query={part.output.query || ''}
        searchRadius={'radius' in part.output ? Number(part.output.radius) || 1000 : 1000}
      />
    );
}
  return null;
}
