import { IIconUrls } from '../../common/types';

/**
 * Api interfaces for cards endpoint
 */
export interface IApiCards {
  items: IApiCard[];
}

export interface IApiCard {
  name: string;
  maxLevel: number;
  iconUrls: IIconUrls;
}
