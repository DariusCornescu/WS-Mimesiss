import { auth } from '@clerk/nextjs/server';
import { getAllWorkshops, getMyRegisteredWorkshopIds } from '@/app/congres/workshops/actions';
import { MAX_WORKSHOPS_PER_USER, workshopEntitlements } from '@/lib/registration';
import { currentEpochSeconds } from '@/lib/path-project';
import type { Workshop } from '@/types/models';
import WorkshopListClient from './WorkshopListClient';

interface WorkshopListProps {
  workshopVisibleToPublic: boolean;
}

type ExtendedWorkshop = {
  isRegistered: boolean;
} & Workshop;

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

export default async function WorkshopList({ workshopVisibleToPublic }: WorkshopListProps) {
  // If workshops are not visible to public, show coming soon message
  if (!workshopVisibleToPublic) {
    return null;
  }

  const [workshops, { userId }] = await Promise.all([getAllWorkshops(), auth()]);

  // One auth lookup and one query for the viewer's registrations.
  const workshopIds = workshops.map(w => w._id?.toString()).filter(isString);
  const [registered, entitlement] = await Promise.all([
    getMyRegisteredWorkshopIds(workshopIds),
    userId ? workshopEntitlements([userId]).then(map => map.get(userId)) : Promise.resolve(undefined),
  ]);
  // The same allowance registration enforces: the ticket's base places plus add-ons.
  const holdsTicket = entitlement?.holdsTicket ?? false;
  const allowedWorkshops = holdsTicket ? MAX_WORKSHOPS_PER_USER + (entitlement?.extraPlaces ?? 0) : 0;
  const extendedWorkshops: ExtendedWorkshop[] = workshops.flatMap(w => {
    const workshopId = w._id?.toString();
    return isString(workshopId) ? [{ ...w, isRegistered: registered.has(workshopId) }] : [];
  });

  if (extendedWorkshops.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">
          Nu sunt workshop-uri disponibile momentan.
        </p>
      </div>
    );
  }

  const plainWorkshops = extendedWorkshops.map(w => {
    const workshopId = w._id ? w._id.toString() : (w.id || '');
    return {
      _id: workshopId,
      id: workshopId,
      title: w.title,
      description: w.description,
      date: w.date ? new Date(w.date).toISOString() : '',
      time: w.time,
      location: w.location,
      maxParticipants: w.maxParticipants,
      currentParticipants: w.currentParticipants,
      instructor: w.instructor,
      status: w.status,
      wsType: w.wsType,
      url: w.url,
      isRegistered: w.isRegistered,
      createdAt: w.createdAt ? new Date(w.createdAt).toISOString() : '',
      updatedAt: w.updatedAt ? new Date(w.updatedAt).toISOString() : '',
    };
  });

  return (
    <WorkshopListClient
      initialWorkshops={plainWorkshops}
      isSignedIn={Boolean(userId)}
      holdsTicket={holdsTicket}
      allowedWorkshops={allowedWorkshops}
      renderedAt={currentEpochSeconds()}
    />
  );
}