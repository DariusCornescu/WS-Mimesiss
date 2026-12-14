'use server'

import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import { Ticket as TicketType } from "@/types/models";
import { Ticket, Payment, IssuedTicket } from "@/models";
import { PaymentAttempt } from "@/models/PaymentAttempt";
import { requireRole, requireRoleAction } from "@/lib/auth";
import { parseWith, ticketCreateInput, ticketUpdateInput } from "@/lib/validation";
import { ticketsTaken } from "@/lib/ticket-stock";

// Get all tickets
export async function getAllTickets(): Promise<TicketType[]> {
	await requireRole('admin');

	const tickets = await Ticket.find().lean();
	if (!tickets) {
		throw new Error('No tickets found');
	}

	// Convert to plain objects to ensure serializability
	const plain = JSON.parse(JSON.stringify(tickets)) as TicketType[];
	const taken = await ticketsTaken(plain.map(ticket => String(ticket._id)));
	return plain.map(ticket => ({ ...ticket, sold: taken.get(String(ticket._id)) ?? 0 }));
}

// Server action errors are masked in production builds, so expected failures
// are returned as values the admin forms can show instead of being thrown.
export type TicketActionResult = { success: true } | { success: false; error: string };

export async function createTicket(data: {
	title: string;
	description: string;
	price: number;
	features: string[];
	type: string;
	enabled?: boolean;
	category?: 'workshop' | 'ball';
	maxQuantity?: number | null;
	workshopAccess?: boolean;
	extraWorkshops?: number;
}): Promise<TicketActionResult> {
	const denied = await requireRoleAction('admin');
	if (denied) return denied;

	const parsed = parseWith(ticketCreateInput, data);
	if (!parsed.ok) {
		return { success: false, error: parsed.error };
	}

	const extraWorkshops = parsed.data.category === 'ball' ? 0 : parsed.data.extraWorkshops ?? 0;
	const ticket = new Ticket({
		...parsed.data,
		enabled: parsed.data.enabled ?? true,
		category: parsed.data.category ?? 'workshop',
		maxQuantity: parsed.data.maxQuantity ?? null,
		// An add-on extends a workshop ticket; it never opens registration alone.
		workshopAccess: extraWorkshops > 0 ? false : parsed.data.workshopAccess ?? false,
		extraWorkshops,
	});
	try {
		await connectDB();
		await ticket.save();
	} catch (error) {
		console.error('Error creating ticket:', error);
		return { success: false, error: 'Biletul nu a putut fi creat. Încearcă din nou.' };
	}
	revalidatePath('/admin/tickets');
	return { success: true };
}

export async function updateTicket(ticketId: string, data: {
	title?: string;
	description?: string;
	price?: number;
	features?: string[];
	type?: string;
	enabled?: boolean;
	category?: 'workshop' | 'ball';
	maxQuantity?: number | null;
	workshopAccess?: boolean;
	extraWorkshops?: number;
}): Promise<TicketActionResult> {
	const denied = await requireRoleAction('admin');
	if (denied) return denied;

	const parsed = parseWith(ticketUpdateInput, data);
	if (!parsed.ok) {
		return { success: false, error: parsed.error };
	}
	if (!mongoose.isValidObjectId(ticketId)) {
		return { success: false, error: 'Identificator de bilet invalid' };
	}

	try {
		await connectDB();
		const ticket = await Ticket.findById(ticketId);
		if (!ticket) {
			return { success: false, error: 'Biletul nu a fost găsit.' };
		}

		// Entitlements are read live from the ticket type, so changing them after
		// a sale would silently change what every buyer already paid for.
		const nextCategory = parsed.data.category ?? ticket.category ?? 'workshop';
		const nextExtra = nextCategory === 'ball' ? 0 : parsed.data.extraWorkshops ?? ticket.extraWorkshops ?? 0;
		const nextAccess = nextExtra > 0 ? false : parsed.data.workshopAccess ?? ticket.workshopAccess ?? false;
		const changesEntitlements =
			nextCategory !== (ticket.category ?? 'workshop') ||
			nextExtra !== (ticket.extraWorkshops ?? 0) ||
			nextAccess !== (ticket.workshopAccess ?? false);
		if (changesEntitlements) {
			const sold = (await ticketsTaken([ticketId])).get(ticketId) ?? 0;
			if (sold > 0) {
				return {
					success: false,
					error: `Biletul are deja ${sold} ${sold === 1 ? 'vânzare' : 'vânzări'} sau plăți în curs, așa că nu îi mai poți schimba categoria, accesul la workshopuri sau workshopurile suplimentare. Creează un bilet nou pentru alte condiții.`,
				};
			}
		}

		ticket.title = parsed.data.title ?? ticket.title;
		ticket.description = parsed.data.description ?? ticket.description;
		ticket.price = parsed.data.price ?? ticket.price;
		ticket.features = parsed.data.features ?? ticket.features;
		ticket.type = parsed.data.type ?? ticket.type;
		ticket.enabled = parsed.data.enabled ?? ticket.enabled;
		if (parsed.data.category) ticket.category = parsed.data.category;
		// null clears the limit; undefined leaves it as it is.
		if (parsed.data.maxQuantity !== undefined) ticket.maxQuantity = parsed.data.maxQuantity;
		if (parsed.data.workshopAccess !== undefined) ticket.workshopAccess = parsed.data.workshopAccess;
		if (parsed.data.extraWorkshops !== undefined) ticket.extraWorkshops = parsed.data.extraWorkshops;
		if (ticket.category === 'ball') ticket.extraWorkshops = 0;
		// An add-on extends a workshop ticket; it never opens registration alone.
		if ((ticket.extraWorkshops ?? 0) > 0) ticket.workshopAccess = false;
		await ticket.save();
	} catch (error) {
		console.error('Error updating ticket:', error);
		return { success: false, error: 'Biletul nu a putut fi actualizat. Încearcă din nou.' };
	}

	revalidatePath('/admin/tickets');
	return { success: true };
}


export async function deleteTicket(ticketId: string): Promise<TicketActionResult> {
	const denied = await requireRoleAction('admin');
	if (denied) return denied;

	if (!mongoose.isValidObjectId(ticketId)) {
		return { success: false, error: 'Identificator de bilet invalid' };
	}

	try {
		await connectDB();
		const [hasPayments, hasAttempts, hasIssued] = await Promise.all([
			Payment.exists({ ticketId }),
			PaymentAttempt.exists({ $or: [{ ticketId }, { addOnTicketId: ticketId }] }),
			IssuedTicket.exists({ ticketTypeId: ticketId }),
		]);

		if (hasPayments || hasAttempts || hasIssued) {
			return { success: false, error: 'Acest bilet are plăți sau bilete emise asociate și nu poate fi șters. Dezactivează-l în schimb.' };
		}

		const result = await Ticket.deleteOne({ _id: ticketId });
		if (!result || result.deletedCount === 0) {
			return { success: false, error: 'Biletul nu a fost găsit.' };
		}
	} catch (error) {
		console.error('Error deleting ticket:', error);
		return { success: false, error: 'Biletul nu a putut fi șters. Încearcă din nou.' };
	}

	revalidatePath('/admin/tickets');
	return { success: true };
}

export async function getTicketById(ticketId: string): Promise<TicketType | null> {
	await requireRole('admin');
	await connectDB();

	if (!mongoose.isValidObjectId(ticketId)) {
		return null;
	}

	const ticket = await Ticket.findById(ticketId).lean();
	if (!ticket) {
		return null;
	}

	// Convert to plain object to ensure serializability
	return JSON.parse(JSON.stringify(ticket)) as TicketType;
}