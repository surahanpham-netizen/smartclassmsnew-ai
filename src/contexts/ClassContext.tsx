import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { ClassRoom } from '../types';
import { StorageService } from '../services/storage';

interface ClassContextType {
  classes: ClassRoom[];
  currentClass: ClassRoom | null;
  setCurrentClassId: (id: string) => void;
  refreshClasses: () => void;
  createClass: (cls: Omit<ClassRoom, 'id' | 'studentCount' | 'attendanceRate' | 'pendingAssignmentsCount' | 'alertCount'>) => ClassRoom;
  updateClass: (id: string, updates: Partial<ClassRoom>) => void;
  deleteClass: (id: string) => void;
  duplicateClass: (id: string) => ClassRoom | null;
}

const ClassContext = createContext<ClassContextType | undefined>(undefined);

export const ClassProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [currentClassId, setCurrentClassIdState] = useState<string>('class-6a1');

  const refreshClasses = () => {
    const list = StorageService.getClasses();
    setClasses(list);
  };

  useEffect(() => {
    refreshClasses();

    const handleStorage = () => refreshClasses();
    window.addEventListener('smartclass_storage_update', handleStorage);
    return () => window.removeEventListener('smartclass_storage_update', handleStorage);
  }, []);

  const currentClass = classes.find(c => c.id === currentClassId) || classes[0] || null;

  const setCurrentClassId = (id: string) => {
    setCurrentClassIdState(id);
  };

  const createClass = (data: Omit<ClassRoom, 'id' | 'studentCount' | 'attendanceRate' | 'pendingAssignmentsCount' | 'alertCount'>): ClassRoom => {
    const newClass: ClassRoom = {
      ...data,
      id: `class-${Date.now()}`,
      studentCount: 0,
      attendanceRate: 100,
      pendingAssignmentsCount: 0,
      alertCount: 0
    };
    const nextList = [...classes, newClass];
    StorageService.setClasses(nextList);
    setClasses(nextList);
    setCurrentClassIdState(newClass.id);
    return newClass;
  };

  const updateClass = (id: string, updates: Partial<ClassRoom>) => {
    const nextList = classes.map(c => (c.id === id ? { ...c, ...updates } : c));
    StorageService.setClasses(nextList);
    setClasses(nextList);
  };

  const deleteClass = (id: string) => {
    const nextList = classes.filter(c => c.id !== id);
    StorageService.setClasses(nextList);
    setClasses(nextList);
    if (currentClassId === id && nextList.length > 0) {
      setCurrentClassIdState(nextList[0].id);
    }
  };

  const duplicateClass = (id: string): ClassRoom | null => {
    const target = classes.find(c => c.id === id);
    if (!target) return null;
    const duplicated: ClassRoom = {
      ...target,
      id: `class-${Date.now()}`,
      name: `${target.name} (Bản sao)`,
      code: `${target.code}-COPY`,
      studentCount: 0,
      attendanceRate: 100,
      pendingAssignmentsCount: 0,
      alertCount: 0
    };
    const nextList = [...classes, duplicated];
    StorageService.setClasses(nextList);
    setClasses(nextList);
    return duplicated;
  };

  return (
    <ClassContext.Provider
      value={{
        classes,
        currentClass,
        setCurrentClassId,
        refreshClasses,
        createClass,
        updateClass,
        deleteClass,
        duplicateClass
      }}
    >
      {children}
    </ClassContext.Provider>
  );
};

export const useClass = (): ClassContextType => {
  const context = useContext(ClassContext);
  if (!context) {
    throw new Error('useClass must be used within a ClassProvider');
  }
  return context;
};
