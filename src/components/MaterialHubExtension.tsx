import React, { useMemo } from 'react';
import type { MaterialResource } from '../types';
import { MaterialIntelligencePanel } from './materials/MaterialIntelligencePanel';

type Props = { currentUser: any; effectiveRole?: string; materials: MaterialResource[] };
const norm = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/^grade\s*/, '');
const isUniversal = (value: unknown) =>
  !String(value ?? '').trim() ||
  /^(all|all grades|all sections|entire school|school-wide|everyone)$/i.test(String(value).trim());
const splitAssignedClass = (value: unknown) => {
  if (typeof value !== 'string') return { grade: '', section: '' };
  const parts = value.split(/[_|]/).map((part) => part.trim());
  return { grade: parts[0] || '', section: parts[1] || '' };
};

export default function MaterialHubExtension({ currentUser, effectiveRole, materials }: Props) {
  const role = String(effectiveRole || currentUser?.role || 'student').toLowerCase();
  const isStaff = ['teacher', 'coordinator', 'hod', 'admin', 'super_admin'].includes(role);
  const isInstitutionalStaff = role === 'admin' || role === 'super_admin';
  const assignedPairs = Array.isArray(currentUser?.assignedClasses)
    ? currentUser.assignedClasses.map(splitAssignedClass).filter((pair) => pair.grade && pair.section)
    : [];
  const assignedGrades =
    Array.isArray(currentUser?.assignedGrades) && currentUser.assignedGrades.length
      ? currentUser.assignedGrades
      : assignedPairs.length
        ? assignedPairs.map((pair) => pair.grade)
        : [currentUser?.grade].filter(Boolean);
  const assignedSections =
    Array.isArray(currentUser?.assignedSections) && currentUser.assignedSections.length
      ? currentUser.assignedSections
      : assignedPairs.length
        ? assignedPairs.map((pair) => pair.section)
        : [currentUser?.section].filter(Boolean);

  const visibleMaterials = useMemo(
    () =>
      (materials || []).filter((item) => {
        const uid = String(currentUser?.uid || currentUser?.id || '');
        if (item.visibility === 'private' && item.uploaderUid !== uid) return false;
        if (item.visibility === 'teacher' && !isStaff) return false;
        if (item.isPublic === false && item.uploaderUid !== uid && !isStaff) return false;
        if (
          Array.isArray(item.visibleToGrades) &&
          item.visibleToGrades.length &&
          !item.visibleToGrades.some(
            (g) => norm(g) === norm(currentUser?.grade) || (isStaff && assignedGrades.some((assigned: any) => norm(g) === norm(assigned)))
          )
        ) {
          return false;
        }
        if (
          Array.isArray(item.visibleToSections) &&
          item.visibleToSections.length &&
          !item.visibleToSections.some(
            (section) =>
              norm(section) === norm(currentUser?.section) ||
              (isStaff && assignedSections.some((assigned: any) => norm(section) === norm(assigned)))
          )
        ) {
          return false;
        }
        if (!isStaff && item.classGrade && !isUniversal(item.classGrade) && norm(item.classGrade) !== norm(currentUser?.grade)) {
          return false;
        }
        if (!isStaff && item.classSection && !isUniversal(item.classSection) && norm(item.classSection) !== norm(currentUser?.section)) {
          return false;
        }
        if (isStaff && !isInstitutionalStaff && item.classGrade && !isUniversal(item.classGrade)) {
          const gradeMatch = assignedGrades.some((grade: any) => norm(grade) === norm(item.classGrade));
          if (!gradeMatch) return false;
          if (item.classSection && !isUniversal(item.classSection)) {
            const exactPairMatch = assignedPairs.length
              ? assignedPairs.some((pair) => norm(pair.grade) === norm(item.classGrade) && norm(pair.section) === norm(item.classSection))
              : assignedSections.some((section: any) => norm(section) === norm(item.classSection));
            if (!exactPairMatch) return false;
          }
        }
        return true;
      }),
    [
      materials,
      currentUser?.uid,
      currentUser?.id,
      currentUser?.grade,
      currentUser?.section,
      currentUser?.assignedClasses,
      currentUser?.assignedGrades,
      currentUser?.assignedSections,
      isStaff,
      isInstitutionalStaff,
    ]
  );

  if (role === 'parent' || role === 'guardian') return null;

  return (
    <div className="mt-8 rounded-3xl border border-indigo-500/20 bg-slate-950/50 p-4 sm:p-6">
      <MaterialIntelligencePanel currentUser={currentUser} materials={visibleMaterials} />
    </div>
  );
}
