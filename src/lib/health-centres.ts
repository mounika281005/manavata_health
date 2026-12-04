export function mapHealthCentre(centre: any) {
  const campList = centre.camps ?? [];
  const doctors = new Set<string>();
  const volunteers = new Set<string>();
  let patients = 0;
  for (const camp of campList) {
    patients += camp.patientVisits.length;
    for (const assignment of camp.assignments) {
      if (assignment.doctorId) doctors.add(assignment.doctorId);
      if (assignment.volunteerId) volunteers.add(assignment.volunteerId);
    }
  }
  const latest = campList.map((camp: { startsAt: Date }) => camp.startsAt).sort((a: Date, b: Date) => b.getTime() - a.getTime())[0];
  return {
    id: centre.id,
    name: centre.name,
    city: centre.mandal ?? "",
    district: centre.district ?? "",
    state: centre.state ?? "",
    country: centre.country,
    villages: centre.villages.length,
    camps: campList.length,
    patients,
    doctors: doctors.size,
    volunteers: volunteers.size,
    lastActivity: latest?.toISOString() ?? "",
    initials: centre.name.split(/\s+/).slice(0, 2).map((word: string) => word[0]).join("").toUpperCase(),
    code: centre.code,
    address: centre.address,
    mandal: centre.mandal,
    phone: centre.phone,
  };
}
